/**
 * Evolution API Service
 * Sends messages through Evolution API
 */

import axios from 'axios';

const EVOLUTION_URL = process.env.EVOLUTION_API_URL || 'http://localhost:8080';
const EVOLUTION_KEY = process.env.EVOLUTION_API_KEY || '';
const EVOLUTION_INSTANCE = process.env.EVOLUTION_INSTANCE || 'clownvps-bot';

/**
 * Send a text message via Evolution API
 */
export async function sendMessage(phoneNumber: string, text: string): Promise<boolean> {
    try {
        // Ensure phone number is in correct format
        const formattedNumber = formatPhoneNumber(phoneNumber);

        console.log(`[Evolution] Sending message to ${formattedNumber}`);

        const response = await axios.post(
            `${EVOLUTION_URL}/message/sendText/${EVOLUTION_INSTANCE}`,
            {
                number: formattedNumber,
                text: text,
            },
            {
                headers: {
                    'apikey': EVOLUTION_KEY,
                    'Content-Type': 'application/json',
                },
                timeout: 10000,
            }
        );

        if (response.status === 200 || response.status === 201) {
            console.log(`[Evolution] Message sent successfully`);
            return true;
        }

        console.error(`[Evolution] Unexpected status: ${response.status}`);
        return false;
    } catch (error) {
        console.error('[Evolution] Failed to send message:', error instanceof Error ? error.message : error);
        return false;
    }
}

/**
 * Send location message
 */
export async function sendLocation(
    phoneNumber: string,
    latitude: number,
    longitude: number,
    name?: string,
    address?: string
): Promise<boolean> {
    try {
        const formattedNumber = formatPhoneNumber(phoneNumber);

        const response = await axios.post(
            `${EVOLUTION_URL}/message/sendLocation/${EVOLUTION_INSTANCE}`,
            {
                number: formattedNumber,
                latitude,
                longitude,
                name: name || 'Ubicación',
                address: address || '',
            },
            {
                headers: {
                    'apikey': EVOLUTION_KEY,
                    'Content-Type': 'application/json',
                },
                timeout: 10000,
            }
        );

        return response.status === 200 || response.status === 201;
    } catch (error) {
        console.error('[Evolution] Failed to send location:', error instanceof Error ? error.message : error);
        return false;
    }
}

/**
 * Send buttons message (for quick replies)
 */
export async function sendButtons(
    phoneNumber: string,
    text: string,
    buttons: Array<{ buttonId: string; buttonText: { displayText: string } }>
): Promise<boolean> {
    try {
        const formattedNumber = formatPhoneNumber(phoneNumber);

        const response = await axios.post(
            `${EVOLUTION_URL}/message/sendButtons/${EVOLUTION_INSTANCE}`,
            {
                number: formattedNumber,
                buttonMessage: {
                    text,
                    buttons,
                },
            },
            {
                headers: {
                    'apikey': EVOLUTION_KEY,
                    'Content-Type': 'application/json',
                },
                timeout: 10000,
            }
        );

        return response.status === 200 || response.status === 201;
    } catch (error) {
        console.error('[Evolution] Failed to send buttons:', error instanceof Error ? error.message : error);
        return false;
    }
}

/**
 * Format phone number for WhatsApp
 */
function formatPhoneNumber(phone: string): string {
    // Remove @s.whatsapp.net suffix if present
    let cleaned = phone.replace('@s.whatsapp.net', '').replace('@c.us', '');

    // Remove any non-digit characters
    cleaned = cleaned.replace(/\D/g, '');

    // Add Ecuador country code if not present
    if (cleaned.length === 9 || cleaned.length === 10) {
        cleaned = '593' + cleaned;
    }

    return cleaned;
}

/**
 * Check if Evolution API is reachable
 */
export async function healthCheck(): Promise<boolean> {
    try {
        const response = await axios.get(`${EVOLUTION_URL}/instance/fetchInstances`, {
            headers: {
                'apikey': EVOLUTION_KEY,
            },
            timeout: 5000,
        });
        return response.status === 200;
    } catch {
        return false;
    }
}

export const evolutionService = {
    sendMessage,
    sendLocation,
    sendButtons,
    healthCheck,
    formatPhoneNumber,
};

export default evolutionService;
