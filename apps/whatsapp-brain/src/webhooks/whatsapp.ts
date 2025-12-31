import { Router } from 'express';
import { conversationManager } from '../state/conversationManager';
import { processMessage } from '../ai/agent';
import * as evolutionService from '../services/evolutionService';

const router = Router();

router.post('/whatsapp', async (req, res) => {
    try {
        const webhook = req.body;

        // Extraer número de teléfono
        const phoneNumber = webhook.key?.remoteJid?.replace('@s.whatsapp.net', '');

        if (!phoneNumber) {
            return res.status(200).send('OK');
        }

        let messageText: string | null = null;
        let location: { lat: number; lon: number } | null = null;

        // Detectar tipo de mensaje
        if (webhook.message?.conversation) {
            // Mensaje de texto normal
            messageText = webhook.message.conversation;
        }
        else if (webhook.message?.extendedTextMessage?.text) {
            // Mensaje de texto extendido
            messageText = webhook.message.extendedTextMessage.text;
        }
        else if (webhook.message?.locationMessage) {
            // Ubicación GPS
            location = {
                lat: webhook.message.locationMessage.degreesLatitude,
                lon: webhook.message.locationMessage.degreesLongitude
            };
            messageText = `[El cliente envió su ubicación GPS: lat ${location.lat}, lon ${location.lon}. Usa calcular_envio con estas coordenadas]`;
        }

        if (!messageText && !location) {
            return res.status(200).send('OK');
        }

        // Obtener historial de conversación
        const history = conversationManager.get(phoneNumber) || [];

        // Procesar mensaje con la IA
        const response = await processMessage(phoneNumber, messageText!, history);

        // Actualizar historial
        conversationManager.update(phoneNumber, [
            ...history,
            { role: 'user', content: messageText! },
            { role: 'assistant', content: response }
        ]);

        // Enviar respuesta al cliente
        await evolutionService.sendMessage(phoneNumber, response);

        res.status(200).json({ success: true });
    } catch (error: any) {
        console.error('Webhook error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
