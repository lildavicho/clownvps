/**
 * WhatsApp Webhook Handler
 * Processes incoming messages from Evolution API
 */

import { Router, Request, Response, type Router as ExpressRouter } from 'express';
import { conversationManager } from '../state/conversationManager.js';
import { runAgent } from '../ai/agent.js';
import { evolutionService } from '../services/evolutionService.js';
import { EvolutionWebhook } from '../types/index.js';

const router: ExpressRouter = Router();

/**
 * POST /webhook/whatsapp
 * Handle incoming WhatsApp messages from Evolution API
 */
router.post('/whatsapp', async (req: Request, res: Response) => {
    try {
        const webhook = req.body as EvolutionWebhook;

        // Handle different webhook structures
        const key = webhook.data?.key || webhook.key;
        const message = webhook.data?.message || webhook.message;

        // Ignore messages sent by ourselves
        if (key?.fromMe) {
            return res.status(200).json({ status: 'ignored', reason: 'own message' });
        }

        // Extract phone number
        const remoteJid = key?.remoteJid;
        if (!remoteJid) {
            return res.status(200).json({ status: 'ignored', reason: 'no remoteJid' });
        }

        const phoneNumber = remoteJid.replace('@s.whatsapp.net', '').replace('@c.us', '');

        // Extract message content
        let messageText = message?.conversation || message?.extendedTextMessage?.text;

        // Check for location message
        let locationData: { lat: number; lon: number } | undefined;
        if (message?.locationMessage) {
            locationData = {
                lat: message.locationMessage.degreesLatitude || 0,
                lon: message.locationMessage.degreesLongitude || 0,
            };

            // Store location in conversation state
            conversationManager.setCustomerLocation(phoneNumber, locationData.lat, locationData.lon);

            messageText = messageText || `Compartí mi ubicación: lat=${locationData.lat}, lon=${locationData.lon}`;
        }

        // Skip if no message content
        if (!messageText && !locationData) {
            return res.status(200).json({ status: 'ignored', reason: 'no message content' });
        }

        console.log(`[Webhook] Message from ${phoneNumber}: "${messageText?.substring(0, 50)}..."`);

        // Process with AI agent using existing runAgent function
        const response = await runAgent({
            threadId: phoneNumber,
            customerId: phoneNumber,
            text: messageText || '',
        });

        // Send response via Evolution API
        const sent = await evolutionService.sendMessage(phoneNumber, response);

        if (!sent) {
            console.error(`[Webhook] Failed to send response to ${phoneNumber}`);
        }

        // Respond to Evolution API webhook
        res.status(200).json({
            success: true,
            processed: true,
        });
    } catch (error) {
        console.error('[Webhook] Error processing message:', error);

        // Always respond 200 to avoid webhook retries
        res.status(200).json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});

/**
 * GET /webhook/whatsapp
 * Health check for webhook endpoint
 */
router.get('/whatsapp', (req: Request, res: Response) => {
    res.json({
        status: 'active',
        activeConversations: conversationManager.getActiveCount(),
        timestamp: new Date().toISOString(),
    });
});

/**
 * POST /webhook/whatsapp/status
 * Handle message status updates (delivered, read, etc.)
 */
router.post('/whatsapp/status', (req: Request, res: Response) => {
    // Log status but don't process
    console.log('[Webhook] Status update:', req.body?.event);
    res.status(200).json({ status: 'received' });
});

export default router;
