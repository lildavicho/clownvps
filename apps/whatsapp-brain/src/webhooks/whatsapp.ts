/**
 * WhatsApp webhook receiver (ClownVPS).
 *
 * Supported providers:
 * - Meta WhatsApp Cloud API (payload shape: { object: 'whatsapp_business_account', entry: [...] })
 * - Evolution API (payload parsed by parseEvolutionWebhook)
 *
 * Security:
 * - Optional shared secret header: x-webhook-key (WHATSAPP_WEBHOOK_API_KEY)
 * - Optional Meta signature verification: x-hub-signature-256 (WHATSAPP_APP_SECRET)
 *
 * Operational note:
 * - Auto-replies are disabled by default. Enable explicitly with WHATSAPP_AUTOREPLY_ENABLED=true.
 */

import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';

import { processMessage as processAiMessage } from '../ai/agent.js';
import { appendConversationMessage, getRecentConversationMessages } from '../services/conversationService.js';
import { query } from '../config/database.js';
import { parseEvolutionWebhook, sendWhatsAppText } from '../whatsapp.js';
import { checkRateLimit } from '../utils/rateLimiter.js';

const router: Router = Router();

// =============================================================================
// CONFIGURATION
// =============================================================================

const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || 'ClownVPS_WhatsApp_Verify_2024';

// Meta WhatsApp Cloud API (optional; only required if you use Meta as provider)
const META_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || '';
const META_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
const META_APP_SECRET = process.env.WHATSAPP_APP_SECRET || '';

// Multi-tenant context (required to persist conversations/audit in DB)
const TENANT_ID = process.env.TENANT_ID || '';

// Automation controls (disabled by default)
const AUTOREPLY_ENABLED = String(process.env.WHATSAPP_AUTOREPLY_ENABLED || '').toLowerCase() === 'true';

// Optional webhook shared secret header (useful for Evolution)
const WEBHOOK_API_KEY = process.env.WHATSAPP_WEBHOOK_API_KEY || '';

// Observability
const LOG_WEBHOOK_PAYLOAD = String(process.env.WHATSAPP_LOG_PAYLOAD || '').toLowerCase() === 'true';

// Abuse control (best-effort, in-memory)
const RATE_LIMIT_MAX = Number(process.env.WHATSAPP_RATE_LIMIT_MAX || '10');
const RATE_LIMIT_WINDOW_MS = 60_000;

// =============================================================================
// TYPES
// =============================================================================

type Provider = 'meta' | 'evolution';

type NormalizedInboundMessage = {
  provider: Provider;
  messageId: string;
  from: string;
  type: string;
  text: string;
  raw: unknown;
  contactName?: string;
  phoneNumberId?: string;
};

type RawBodyRequest = Request & { rawBody?: Buffer };

type MetaMessage = {
  from: string;
  id: string;
  timestamp?: string;
  type: string;
  text?: { body?: string };
  interactive?: {
    type?: string;
    button_reply?: { title?: string };
    list_reply?: { title?: string };
  };
  location?: {
    latitude?: number;
    longitude?: number;
    name?: string;
    address?: string;
  };
  image?: {
    caption?: string;
  };
  audio?: unknown;
};

type MetaWebhookPayload = {
  object: string;
  entry: Array<{
    id: string;
    changes: Array<{
      field: string;
      value: {
        metadata?: { phone_number_id?: string; display_phone_number?: string };
        contacts?: Array<{ profile?: { name?: string }; wa_id?: string }>;
        messages?: MetaMessage[];
        statuses?: unknown[];
      };
    }>;
  }>;
};

// =============================================================================
// HELPERS
// =============================================================================

function readHeader(req: Request, name: string): string | null {
  const raw = req.headers[name.toLowerCase()];
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0];
  return null;
}

function isMetaWebhookPayload(payload: unknown): payload is MetaWebhookPayload {
  if (!payload || typeof payload !== 'object') return false;
  const obj = payload as Record<string, unknown>;
  return typeof obj.object === 'string' && Array.isArray(obj.entry);
}

function isAuthorizedWebhookHeader(req: Request): boolean {
  if (!WEBHOOK_API_KEY) return true;
  const provided = readHeader(req, 'x-webhook-key');
  return Boolean(provided && provided === WEBHOOK_API_KEY);
}

function verifyMetaSignature(req: RawBodyRequest): boolean {
  if (!META_APP_SECRET) return false;

  const signatureHeader = readHeader(req, 'x-hub-signature-256');
  if (!signatureHeader) return false;

  const [algo, signatureHex] = signatureHeader.split('=');
  if (algo !== 'sha256' || !signatureHex) return false;

  const rawBody = req.rawBody;
  if (!rawBody) return false;

  const expectedHex = crypto.createHmac('sha256', META_APP_SECRET).update(rawBody).digest('hex');

  try {
    const expected = Buffer.from(expectedHex, 'hex');
    const received = Buffer.from(signatureHex, 'hex');
    if (expected.length !== received.length) return false;
    return crypto.timingSafeEqual(expected, received);
  } catch {
    return false;
  }
}

function isAuthorizedMetaRequest(req: RawBodyRequest): boolean {
  if (META_APP_SECRET) return verifyMetaSignature(req);
  if (WEBHOOK_API_KEY) return isAuthorizedWebhookHeader(req);
  return true;
}

function isAuthorizedEvolutionRequest(req: Request): boolean {
  if (WEBHOOK_API_KEY) return isAuthorizedWebhookHeader(req);
  return true;
}

function normalizeEvolutionPayload(payload: unknown): NormalizedInboundMessage[] {
  const messages = parseEvolutionWebhook(payload);
  return messages
    .filter((m) => !m.fromMe)
    .map((m) => ({
      provider: 'evolution' as const,
      messageId: m.messageId,
      from: m.from,
      type: m.imageUrl || m.imageDataUrl ? 'image' : m.text ? 'text' : 'unknown',
      text: m.text,
      raw: m.raw,
    }));
}

function extractMetaMessageText(message: MetaMessage): string {
  if (message.type === 'text') return (message.text?.body ?? '').trim();
  if (message.type === 'interactive') {
    return (
      message.interactive?.button_reply?.title?.trim() ??
      message.interactive?.list_reply?.title?.trim() ??
      ''
    );
  }
  if (message.type === 'location') {
    const lat = message.location?.latitude;
    const lon = message.location?.longitude;
    if (typeof lat === 'number' && typeof lon === 'number') return `GPS: lat ${lat}, lon ${lon}`;
    return 'Ubicacion recibida';
  }
  if (message.type === 'image') return (message.image?.caption ?? '').trim();
  return '';
}

function normalizeMetaPayload(payload: MetaWebhookPayload): NormalizedInboundMessage[] {
  if (payload.object !== 'whatsapp_business_account') return [];

  const normalized: NormalizedInboundMessage[] = [];

  for (const entry of payload.entry) {
    for (const change of entry.changes ?? []) {
      if (change.field !== 'messages') continue;

      const contactName = change.value.contacts?.[0]?.profile?.name;
      const phoneNumberId = change.value.metadata?.phone_number_id;

      const messages = change.value.messages ?? [];
      for (const message of messages) {
        normalized.push({
          provider: 'meta',
          messageId: message.id,
          from: message.from,
          type: message.type,
          text: extractMetaMessageText(message),
          raw: { entryId: entry.id, change, message },
          contactName,
          phoneNumberId,
        });
      }
    }
  }

  return normalized;
}

function normalizePersistedText(msg: NormalizedInboundMessage): string {
  const text = msg.text.trim();
  if (text) return text;
  return `[${msg.type}]`;
}

async function persistInboundMessage(tenantId: string, msg: NormalizedInboundMessage): Promise<void> {
  if (!tenantId) return;

  try {
    await query(
      `
        insert into public.inbound_messages (message_id, tenant_id, phone, payload_jsonb)
        values ($1, $2, $3, $4::jsonb)
        on conflict (message_id) do nothing
      `,
      [msg.messageId, tenantId, msg.from, JSON.stringify(msg.raw ?? {})]
    );
  } catch {
    // Best-effort persistence. Missing tables, RLS, or network issues should not break webhook ingestion.
  }

  try {
    await appendConversationMessage({
      tenantId,
      phone: msg.from,
      role: 'user',
      content: normalizePersistedText(msg),
      provider: msg.provider,
      messageId: msg.messageId,
      payload: msg.raw,
    });
  } catch {
    // Best-effort persistence.
  }
}

async function persistOutboundMessage(tenantId: string, msg: NormalizedInboundMessage, responseText: string): Promise<void> {
  if (!tenantId) return;
  try {
    await appendConversationMessage({
      tenantId,
      phone: msg.from,
      role: 'assistant',
      content: responseText,
      provider: msg.provider,
      payload: { in_reply_to: msg.messageId },
    });
  } catch {
    // Best-effort persistence.
  }
}

async function sendMetaText(to: string, text: string): Promise<void> {
  if (!META_ACCESS_TOKEN || !META_PHONE_NUMBER_ID) {
    throw new Error('Meta WhatsApp credentials are not configured (WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID).');
  }

  const url = `https://graph.facebook.com/v18.0/${META_PHONE_NUMBER_ID}/messages`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${META_ACCESS_TOKEN}`,
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body: text },
    }),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    throw new Error(`Meta send failed: ${response.status} ${bodyText}`);
  }
}

async function handleInboundMessage(msg: NormalizedInboundMessage): Promise<void> {
  const rate = checkRateLimit(msg.from, {
    limit: Number.isFinite(RATE_LIMIT_MAX) ? RATE_LIMIT_MAX : 10,
    windowMs: RATE_LIMIT_WINDOW_MS,
  });

  await persistInboundMessage(TENANT_ID, msg);

  // No automatic responses unless explicitly enabled.
  if (!AUTOREPLY_ENABLED) return;

  if (!rate.allowed) {
    const notice = 'Hemos recibido muchos mensajes en poco tiempo. Por favor espera un momento e intenta de nuevo.';
    if (msg.provider === 'meta') {
      await sendMetaText(msg.from, notice).catch(() => null);
    } else {
      await sendWhatsAppText(msg.from, notice).catch(() => null);
    }
    await persistOutboundMessage(TENANT_ID, msg, notice);
    return;
  }

  const text = msg.text.trim();
  if (!text) {
    const help = 'Mensaje recibido. Por favor escribe tu consulta en texto para poder ayudarte.';
    if (msg.provider === 'meta') {
      await sendMetaText(msg.from, help).catch(() => null);
    } else {
      await sendWhatsAppText(msg.from, help).catch(() => null);
    }
    await persistOutboundMessage(TENANT_ID, msg, help);
    return;
  }

  let history: Array<{ role: string; content: string }> = [];
  try {
    history = await getRecentConversationMessages({ tenantId: TENANT_ID, phone: msg.from, limit: 20 });
  } catch {
    history = [];
  }

  const aiResponse = await processAiMessage(msg.from, text, history);
  const reply = aiResponse && aiResponse.trim() ? aiResponse.trim() : 'No pude procesar tu mensaje. Por favor intenta de nuevo.';

  if (msg.provider === 'meta') {
    await sendMetaText(msg.from, reply);
  } else {
    await sendWhatsAppText(msg.from, reply);
  }

  await persistOutboundMessage(TENANT_ID, msg, reply);
}

// =============================================================================
// WEBHOOK GET (Meta verification)
// =============================================================================

router.get('/whatsapp', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'] as string | undefined;
  const token = req.query['hub.verify_token'] as string | undefined;
  const challenge = req.query['hub.challenge'] as string | undefined;

  if (mode && token && challenge) {
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      res.status(200).send(challenge);
      return;
    }

    res.status(403).send('Token invalido');
    return;
  }

  res.json({
    status: 'active',
    service: 'ClownVPS WhatsApp Brain',
    timestamp: new Date().toISOString(),
    config: {
      tenant_id: Boolean(TENANT_ID),
      autoreply_enabled: AUTOREPLY_ENABLED,
      webhook_api_key: Boolean(WEBHOOK_API_KEY),
      meta_signature_verification: Boolean(META_APP_SECRET),
      log_payload: LOG_WEBHOOK_PAYLOAD,
      rate_limit_max: Number.isFinite(RATE_LIMIT_MAX) ? RATE_LIMIT_MAX : null,
    },
  });
});

// =============================================================================
// WEBHOOK POST (Meta + Evolution)
// =============================================================================

router.post('/whatsapp', (req: Request, res: Response) => {
  const body: unknown = req.body;
  const provider: Provider =
    isMetaWebhookPayload(body) && (body as MetaWebhookPayload).object === 'whatsapp_business_account'
      ? 'meta'
      : 'evolution';

  // Authorization
  if (provider === 'meta') {
    if (!isAuthorizedMetaRequest(req as RawBodyRequest)) {
      res.sendStatus(401);
      return;
    }
  } else {
    if (!isAuthorizedEvolutionRequest(req)) {
      res.sendStatus(401);
      return;
    }
  }

  const inboundMessages =
    provider === 'meta' ? normalizeMetaPayload(body as MetaWebhookPayload) : normalizeEvolutionPayload(body);

  if (LOG_WEBHOOK_PAYLOAD) {
    console.log('[Webhook] inbound', { provider, messages: inboundMessages.length, body });
  } else {
    console.log(`[Webhook] inbound provider=${provider} messages=${inboundMessages.length}`);
  }

  // Always ACK immediately to avoid retries from providers.
  res.sendStatus(200);

  if (inboundMessages.length === 0) return;

  setImmediate(() => {
    for (const msg of inboundMessages) {
      void handleInboundMessage(msg).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        console.error('[Webhook] Failed to handle inbound message', {
          provider: msg.provider,
          messageId: msg.messageId,
          from: msg.from,
          error: message,
        });
      });
    }
  });
});

export default router;
