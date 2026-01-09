/**
 * WhatsApp Webhook Handler for ClownVPS
 * 
 * Handles Meta WhatsApp Business API webhooks:
 * - GET: Webhook verification
 * - POST: Receive and process messages
 */

import { Router, Request, Response } from 'express';

const router: Router = Router();

// =============================================================================
// CONFIGURATION
// =============================================================================

const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || 'ClownVPS_WhatsApp_Verify_2024';
const WHATSAPP_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || '';
const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';

// =============================================================================
// TYPES
// =============================================================================

interface WhatsAppMessage {
    from: string;
    id: string;
    timestamp: string;
    type: string;
    text?: { body: string };
    interactive?: {
        type: string;
        button_reply?: { id: string; title: string };
        list_reply?: { id: string; title: string };
    };
    location?: {
        latitude: number;
        longitude: number;
        name?: string;
        address?: string;
    };
    image?: {
        id: string;
        mime_type: string;
        sha256: string;
        caption?: string;
    };
    audio?: {
        id: string;
        mime_type: string;
    };
}

interface WhatsAppContact {
    profile: { name: string };
    wa_id: string;
}

interface WhatsAppMetadata {
    display_phone_number: string;
    phone_number_id: string;
}

interface WhatsAppChange {
    value: {
        messaging_product: string;
        metadata: WhatsAppMetadata;
        contacts?: WhatsAppContact[];
        messages?: WhatsAppMessage[];
        statuses?: any[];
    };
    field: string;
}

interface WhatsAppEntry {
    id: string;
    changes: WhatsAppChange[];
}

interface WhatsAppWebhookPayload {
    object: string;
    entry: WhatsAppEntry[];
}

// =============================================================================
// WEBHOOK GET - VERIFICATION
// =============================================================================

router.get('/whatsapp', (req: Request, res: Response) => {
    const mode = req.query['hub.mode'] as string;
    const token = req.query['hub.verify_token'] as string;
    const challenge = req.query['hub.challenge'] as string;

    console.log('');
    console.log('='.repeat(60));
    console.log('🔐 WEBHOOK VERIFICATION REQUEST');
    console.log('='.repeat(60));
    console.log('Mode:', mode);
    console.log('Token recibido:', token ? token.substring(0, 10) + '...' : 'none');
    console.log('Challenge:', challenge);
    console.log('Token esperado:', VERIFY_TOKEN.substring(0, 10) + '...');
    console.log('='.repeat(60));

    if (mode && token) {
        if (mode === 'subscribe' && token === VERIFY_TOKEN) {
            console.log('✅ Webhook verificado correctamente por Meta');
            res.status(200).send(challenge);
            return;
        }
        console.error('❌ Token de verificación incorrecto');
        res.status(403).send('Token inválido');
        return;
    }

    // Si no es verificación de Meta, devolver status
    res.json({
        status: 'active',
        service: 'ClownVPS WhatsApp Brain',
        timestamp: new Date().toISOString(),
        config: {
            verify_token: !!VERIFY_TOKEN,
            whatsapp_token: !!WHATSAPP_TOKEN,
            phone_number_id: !!PHONE_NUMBER_ID,
            openai_key: !!OPENAI_API_KEY
        }
    });
});

// =============================================================================
// WEBHOOK POST - RECEIVE MESSAGES
// =============================================================================

router.post('/whatsapp', async (req: Request, res: Response) => {
    try {
        // 1. LOG COMPLETO DEL PAYLOAD
        console.log('');
        console.log('='.repeat(60));
        console.log('📨 WEBHOOK POST RECIBIDO');
        console.log('='.repeat(60));
        console.log('Timestamp:', new Date().toISOString());
        console.log('Headers:', JSON.stringify({
            'content-type': req.headers['content-type'],
            'x-hub-signature-256': req.headers['x-hub-signature-256'] ? 'present' : 'missing'
        }));
        console.log('Body:', JSON.stringify(req.body, null, 2));
        console.log('='.repeat(60));
        console.log('');

        const payload = req.body as WhatsAppWebhookPayload;

        // 2. VALIDAR QUE ES WHATSAPP
        if (payload.object !== 'whatsapp_business_account') {
            console.log('[Webhook] ⚠️ No es WhatsApp Business Account, ignorando');
            console.log('[Webhook] Object recibido:', payload.object);
            res.sendStatus(200);
            return;
        }

        // 3. VALIDAR ENTRIES
        if (!payload.entry || !Array.isArray(payload.entry) || payload.entry.length === 0) {
            console.log('[Webhook] ⚠️ No hay entries en el payload');
            res.sendStatus(200);
            return;
        }

        // 4. PROCESAR EN BACKGROUND SIN BLOQUEAR LA RESPUESTA
        // Usar setImmediate para procesar después de responder a Meta
        setImmediate(async () => {
            try {
                for (const entry of payload.entry) {
                    console.log('[Webhook] Procesando entry:', entry.id);

                    if (!entry.changes || !Array.isArray(entry.changes)) {
                        console.log('[Webhook] ⚠️ Entry sin changes');
                        continue;
                    }

                    // 5. PROCESAR CADA CHANGE
                    for (const change of entry.changes) {
                        console.log('[Webhook] Field:', change.field);

                        if (change.field !== 'messages') {
                            console.log('[Webhook] ⚠️ Field no es messages, ignorando');
                            continue;
                        }

                        // Procesar statuses (actualizaciones de estado de mensajes)
                        if (change.value?.statuses && change.value.statuses.length > 0) {
                            for (const status of change.value.statuses) {
                                console.log('[Webhook] 📊 Status update:', {
                                    id: status.id,
                                    status: status.status,
                                    recipient: status.recipient_id
                                });
                            }
                        }

                        // Procesar mensajes
                        const messages = change.value?.messages;
                        const contacts = change.value?.contacts;
                        const metadata = change.value?.metadata;

                        if (!messages || !Array.isArray(messages) || messages.length === 0) {
                            console.log('[Webhook] ⚠️ No hay mensajes en este change');
                            continue;
                        }

                        // 6. PROCESAR CADA MENSAJE
                        for (const message of messages) {
                            const contactName = contacts?.[0]?.profile?.name || 'Cliente';
                            await processMessage(message, metadata, contactName);
                        }
                    }
                }
            } catch (bgError: unknown) {
                const errorMessage = bgError instanceof Error ? bgError.message : 'Unknown error';
                const errorStack = bgError instanceof Error ? bgError.stack : '';
                console.error('');
                console.error('❌ Error en procesamiento background:', errorMessage);
                console.error('Stack:', errorStack);
                console.error('');
            }
        });

        // 5. RESPONDER 200 INMEDIATAMENTE A META
        res.sendStatus(200);

    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        const errorStack = error instanceof Error ? error.stack : '';

        console.error('');
        console.error('❌'.repeat(30));
        console.error('[Webhook] ERROR CRÍTICO:', errorMessage);
        console.error('Stack:', errorStack);
        console.error('❌'.repeat(30));
        console.error('');

        // SIEMPRE responder 200 a Meta para evitar reintentos
        if (!res.headersSent) {
            res.sendStatus(200);
        }
    }
});

// =============================================================================
// PROCESS MESSAGE
// =============================================================================

async function processMessage(
    message: WhatsAppMessage,
    metadata: WhatsAppMetadata | undefined,
    contactName: string
): Promise<void> {
    try {
        const from = message.from;
        const messageId = message.id;
        const timestamp = message.timestamp;
        const type = message.type;

        console.log('');
        console.log('🔔 PROCESANDO MENSAJE');
        console.log('─'.repeat(60));
        console.log('📱 De:', from);
        console.log('👤 Nombre:', contactName);
        console.log('🆔 Message ID:', messageId);
        console.log('📅 Timestamp:', new Date(parseInt(timestamp) * 1000).toISOString());
        console.log('📝 Tipo:', type);
        console.log('📞 Phone Number ID:', metadata?.phone_number_id);

        // EXTRAER TEXTO SEGÚN TIPO DE MENSAJE
        let text = '';

        switch (type) {
            case 'text':
                text = message.text?.body || '';
                break;

            case 'interactive':
                if (message.interactive?.button_reply) {
                    text = message.interactive.button_reply.title;
                } else if (message.interactive?.list_reply) {
                    text = message.interactive.list_reply.title;
                }
                break;

            case 'location':
                const lat = message.location?.latitude;
                const lon = message.location?.longitude;
                text = `[Ubicación GPS: lat ${lat}, lon ${lon}]`;
                break;

            case 'image':
                text = message.image?.caption || '[Imagen recibida]';
                break;

            case 'audio':
                text = '[Mensaje de audio recibido]';
                break;

            default:
                console.log(`⚠️ Tipo de mensaje no soportado: ${type}`);
                text = `[Mensaje tipo ${type} recibido]`;
        }

        console.log('💬 Texto extraído:', text);
        console.log('─'.repeat(60));

        if (!text || text.startsWith('[')) {
            console.log('⚠️ Mensaje sin texto procesable, enviando respuesta genérica');

            if (type === 'audio') {
                await sendWhatsAppMessage(from, '🎤 Recibí tu audio. Por el momento solo puedo leer mensajes de texto. ¿Podrías escribirme tu consulta?');
            } else if (type === 'image') {
                await sendWhatsAppMessage(from, '📷 Recibí tu imagen. ¿En qué puedo ayudarte?');
            }
            return;
        }

        // PROCESAR CON OPENAI
        console.log('🤖 Procesando con OpenAI GPT-4o...');
        const aiResponse = await getAIResponse(text, from, contactName);
        console.log('✅ Respuesta de IA:', aiResponse.substring(0, 100) + (aiResponse.length > 100 ? '...' : ''));

        // ENVIAR RESPUESTA
        console.log('📤 Enviando respuesta a WhatsApp...');
        await sendWhatsAppMessage(from, aiResponse);
        console.log('✅ Mensaje enviado exitosamente a', from);
        console.log('');

    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error('❌ Error procesando mensaje:', errorMessage);

        // Intentar enviar mensaje de error al usuario
        try {
            await sendWhatsAppMessage(
                message.from,
                '😅 Disculpa, tuve un problema técnico. ¿Puedes intentar de nuevo en unos segundos?'
            );
        } catch {
            console.error('❌ También falló enviar mensaje de error');
        }
    }
}

// =============================================================================
// OPENAI INTEGRATION
// =============================================================================

async function getAIResponse(text: string, phone: string, contactName: string): Promise<string> {
    try {
        if (!OPENAI_API_KEY) {
            console.error('[OpenAI] ❌ API Key no configurada');
            return '⚙️ El servicio de IA no está configurado. Por favor contacta al soporte.';
        }

        console.log('[OpenAI] Enviando request...');

        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${OPENAI_API_KEY}`
            },
            body: JSON.stringify({
                model: 'gpt-4o',
                messages: [
                    {
                        role: 'system',
                        content: `Eres ClownBot 🤡, el asistente virtual de ClownVPS - la mejor tienda de vapes en Ecuador.

Tu personalidad:
- Amigable y profesional
- Usas emojis moderadamente
- Respondes de forma concisa pero completa
- Eres experto en vapes y productos de vapeo

Tu trabajo:
1. Ayudar a clientes a encontrar el vape perfecto
2. Responder preguntas sobre productos, precios y disponibilidad
3. Procesar pedidos y calcular envíos
4. Dar recomendaciones personalizadas

Información del cliente:
- Nombre: ${contactName}
- Teléfono: ${phone}

Reglas:
- Si no sabes algo, pide disculpas y ofrece contactar a un asesor
- Siempre mantén un tono amigable
- Ofrece ayuda adicional al final de cada respuesta`
                    },
                    {
                        role: 'user',
                        content: text
                    }
                ],
                temperature: 0.7,
                max_tokens: 500
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('[OpenAI] Error response:', response.status, errorText);
            throw new Error(`OpenAI API error: ${response.status}`);
        }

        const data = await response.json() as {
            choices: Array<{
                message: {
                    content: string;
                };
            }>;
        };

        const aiMessage = data.choices[0]?.message?.content;

        if (!aiMessage) {
            throw new Error('No message content in OpenAI response');
        }

        console.log('[OpenAI] ✅ Respuesta recibida, tokens usados');
        return aiMessage;

    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error('[OpenAI] ❌ Error:', errorMessage);
        return '😅 Disculpa, estoy teniendo problemas técnicos. ¿Puedes intentar de nuevo en un momento?';
    }
}

// =============================================================================
// WHATSAPP SEND MESSAGE
// =============================================================================

async function sendWhatsAppMessage(to: string, text: string): Promise<void> {
    try {
        if (!WHATSAPP_TOKEN) {
            console.error('[WhatsApp] ❌ Access Token no configurado');
            throw new Error('WHATSAPP_ACCESS_TOKEN not configured');
        }

        if (!PHONE_NUMBER_ID) {
            console.error('[WhatsApp] ❌ Phone Number ID no configurado');
            throw new Error('WHATSAPP_PHONE_NUMBER_ID not configured');
        }

        const url = `https://graph.facebook.com/v18.0/${PHONE_NUMBER_ID}/messages`;

        console.log('[WhatsApp] Enviando a:', to);
        console.log('[WhatsApp] URL:', url);
        console.log('[WhatsApp] Mensaje:', text.substring(0, 50) + '...');

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${WHATSAPP_TOKEN}`
            },
            body: JSON.stringify({
                messaging_product: 'whatsapp',
                recipient_type: 'individual',
                to: to,
                type: 'text',
                text: {
                    preview_url: false,
                    body: text
                }
            })
        });

        const responseData = await response.json() as {
            messages?: Array<{ id: string }>;
            error?: { message: string; code: number };
        };

        if (!response.ok) {
            console.error('[WhatsApp] ❌ Error response:', JSON.stringify(responseData));
            throw new Error(`WhatsApp API error: ${responseData.error?.message || response.status}`);
        }

        console.log('[WhatsApp] ✅ Mensaje enviado, ID:', responseData.messages?.[0]?.id);

    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error('[WhatsApp] ❌ Error enviando mensaje:', errorMessage);
        throw error;
    }
}

export default router;