import { Router, Request, Response } from 'express';
import { conversationManager } from '../state/conversationManager.js';
import { processMessage } from '../ai/agent.js';
import * as evolutionService from '../services/evolutionService.js';
import OpenAI from 'openai';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import os from 'os';

const router: Router = Router();
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

interface WebhookPayload {
    key?: {
        remoteJid?: string;
        fromMe?: boolean;
        id?: string;
    };
    message?: {
        conversation?: string;
        extendedTextMessage?: {
            text?: string;
        };
        locationMessage?: {
            degreesLatitude?: number;
            degreesLongitude?: number;
        };
        audioMessage?: {
            url?: string;
            mimetype?: string;
            seconds?: number;
            ptt?: boolean;
        };
    };
}

router.post('/whatsapp', async (req: Request, res: Response) => {
    try {
        const webhook = req.body as WebhookPayload;

        // Extraer número de teléfono
        const phoneNumber = webhook.key?.remoteJid?.replace('@s.whatsapp.net', '');

        if (!phoneNumber) {
            res.status(200).send('OK');
            return;
        }

        // Ignorar mensajes propios
        if (webhook.key?.fromMe) {
            res.status(200).send('OK');
            return;
        }

        let messageText: string | null = null;

        // ===== TEXTO NORMAL =====
        if (webhook.message?.conversation) {
            messageText = webhook.message.conversation;
        }
        // ===== TEXTO EXTENDIDO =====
        else if (webhook.message?.extendedTextMessage?.text) {
            messageText = webhook.message.extendedTextMessage.text;
        }
        // ===== UBICACIÓN GPS =====
        else if (webhook.message?.locationMessage) {
            const lat = webhook.message.locationMessage.degreesLatitude;
            const lon = webhook.message.locationMessage.degreesLongitude;

            if (lat !== undefined && lon !== undefined) {
                messageText = `[El cliente envió su ubicación GPS: lat ${lat}, lon ${lon}. Usa calcular_envio con estas coordenadas exactas]`;
            }
        }
        // ===== AUDIO/VOZ =====
        else if (webhook.message?.audioMessage?.url) {
            try {
                const audioUrl = webhook.message.audioMessage.url;

                // Descargar audio
                const audioResponse = await axios.get<ArrayBuffer>(audioUrl, {
                    responseType: 'arraybuffer'
                });
                const audioBuffer = Buffer.from(audioResponse.data);

                // Usar directorio temporal del sistema (compatible con Windows)
                const tempDir = os.tmpdir();
                const tempPath = path.join(tempDir, `audio-${Date.now()}.ogg`);
                fs.writeFileSync(tempPath, audioBuffer);

                // Transcribir con Whisper
                const transcription = await openai.audio.transcriptions.create({
                    file: fs.createReadStream(tempPath),
                    model: 'whisper-1',
                    language: 'es'
                });

                messageText = transcription.text;

                // Limpiar archivo temporal
                try {
                    fs.unlinkSync(tempPath);
                } catch {
                    // Ignorar error de limpieza
                }

                console.log(`🎤 Audio transcrito de ${phoneNumber}: "${messageText}"`);
            } catch (error) {
                console.error('Error processing audio:', error);
                await evolutionService.sendMessage(
                    phoneNumber,
                    'Lo siento, no pude escuchar tu mensaje de voz 😅 ¿Puedes escribirlo?'
                );
                res.status(200).json({ success: true, audio_error: true });
                return;
            }
        }

        // Si no hay mensaje procesable, salir
        if (!messageText) {
            res.status(200).send('OK');
            return;
        }

        console.log(`📨 Mensaje de ${phoneNumber}: "${messageText.substring(0, 50)}..."`);

        // Obtener historial de conversación (solo mensajes)
        const history = conversationManager.getMessages(phoneNumber);

        // Convertir historial a formato simple para processMessage
        const simpleHistory = history.map(msg => ({
            role: msg.role,
            content: msg.content
        }));

        // Procesar con IA
        const response = await processMessage(phoneNumber, messageText, simpleHistory);

        // Actualizar historial con nuevos mensajes
        const newMessages = [
            ...history,
            { role: 'user' as const, content: messageText },
            { role: 'assistant' as const, content: response }
        ];
        conversationManager.update(phoneNumber, newMessages);

        // Enviar respuesta al cliente
        await evolutionService.sendMessage(phoneNumber, response);

        res.status(200).json({ success: true });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error('Webhook error:', errorMessage);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Health check endpoint
router.get('/whatsapp', (_req: Request, res: Response) => {
    res.json({
        status: 'active',
        timestamp: new Date().toISOString()
    });
});

export default router;
