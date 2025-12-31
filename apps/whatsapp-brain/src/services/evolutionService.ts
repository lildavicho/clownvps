import axios from 'axios';

const EVOLUTION_URL = process.env.WHATSAPP_API_URL || process.env.EVOLUTION_API_URL;
const EVOLUTION_KEY = process.env.EVOLUTION_API_KEY || process.env.AUTHENTICATION_API_KEY;
const INSTANCE_NAME = 'clownvps-bot';

// Enviar mensaje de texto
export async function sendMessage(phoneNumber: string, text: string): Promise<void> {
    try {
        await axios.post(
            `${EVOLUTION_URL}/message/sendText/${INSTANCE_NAME}`,
            {
                number: phoneNumber,
                text: text
            },
            {
                headers: {
                    'apikey': EVOLUTION_KEY,
                    'Content-Type': 'application/json'
                }
            }
        );
    } catch (error: any) {
        console.error('Error sending message:', error.response?.data || error.message);
        throw error;
    }
}

// Enviar imagen con caption
export async function sendImage(
    phoneNumber: string,
    imageUrl: string,
    caption: string
): Promise<void> {
    try {
        await axios.post(
            `${EVOLUTION_URL}/message/sendMedia/${INSTANCE_NAME}`,
            {
                number: phoneNumber,
                mediatype: 'image',
                media: imageUrl,
                caption: caption
            },
            {
                headers: {
                    'apikey': EVOLUTION_KEY,
                    'Content-Type': 'application/json'
                }
            }
        );
    } catch (error: any) {
        console.error('Error sending image:', error.response?.data || error.message);
        // Si falla el envío de imagen, solo loguear pero no romper el flujo
    }
}
