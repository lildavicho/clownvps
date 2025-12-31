import axios, { AxiosError } from 'axios';

const EVOLUTION_URL = process.env.WHATSAPP_API_URL || process.env.EVOLUTION_API_URL;
const EVOLUTION_KEY = process.env.EVOLUTION_API_KEY || process.env.AUTHENTICATION_API_KEY;
const INSTANCE_NAME = process.env.EVOLUTION_INSTANCE || 'clownvps-bot';

// Enviar mensaje de texto
export async function sendMessage(phoneNumber: string, text: string): Promise<void> {
    if (!EVOLUTION_URL || !EVOLUTION_KEY) {
        console.error('Evolution API not configured');
        return;
    }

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
    } catch (error: unknown) {
        const axiosError = error as AxiosError;
        console.error('Error sending message:', axiosError.response?.data || axiosError.message);
        throw error;
    }
}

// Enviar imagen con caption
export async function sendImage(
    phoneNumber: string,
    imageUrl: string,
    caption: string
): Promise<void> {
    if (!EVOLUTION_URL || !EVOLUTION_KEY) {
        console.error('Evolution API not configured');
        return;
    }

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
    } catch (error: unknown) {
        const axiosError = error as AxiosError;
        console.error('Error sending image:', axiosError.response?.data || axiosError.message);
        // No lanzar error para no romper el flujo principal
    }
}

// Verificar estado de la instancia
export async function checkInstanceStatus(): Promise<boolean> {
    if (!EVOLUTION_URL || !EVOLUTION_KEY) {
        return false;
    }

    try {
        const response = await axios.get(
            `${EVOLUTION_URL}/instance/connectionState/${INSTANCE_NAME}`,
            {
                headers: {
                    'apikey': EVOLUTION_KEY
                }
            }
        );
        return response.data?.state === 'open';
    } catch {
        return false;
    }
}
