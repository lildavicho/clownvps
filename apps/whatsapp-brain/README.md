# @clownvaps/whatsapp-brain

WhatsApp integration server for ClownVPS. Receives inbound messages via webhooks and can optionally generate AI responses using OpenAI function calling.

Operational note: auto-replies are disabled by default. Ingest and persistence can be used without sending automated replies.

## Features

- AI agent with function calling (inventory lookup, shipping calculation, pending sale creation)
- Webhook receiver supporting Evolution API payloads (and Meta Cloud API payload shape)
- Conversation persistence in PostgreSQL (optional migration)
- Rate limiting (best-effort, in-memory)
- Human approval workflow via pending sales

## Environment Variables

```env
# Database
DATABASE_URL=postgresql://user:password@host.neon.tech:5432/dbname?sslmode=require

# OpenAI
OPENAI_API_KEY=sk-your-api-key-here

# WhatsApp provider (Evolution API)
WHATSAPP_API_URL=https://your-evolution-api.railway.app
WHATSAPP_API_KEY=your-evolution-api-key
EVOLUTION_INSTANCE=clownvps-bot

# Server
PORT=3001
NODE_ENV=development

# Tenant context
TENANT_ID=00000000-0000-0000-0000-000000000001
BRANCH_ID=00000000-0000-0000-0000-000000000001

# API (optional; used to create pending sales via the API instead of direct DB writes)
CLOWNVPS_API_URL=http://localhost:3000
AUTHENTICATION_API_KEY=server-to-server-key

# Store location (for shipping calculation)
STORE_LAT=-0.1807
STORE_LON=-78.4678

# Webhook security and automation
WHATSAPP_AUTOREPLY_ENABLED=false
WHATSAPP_WEBHOOK_API_KEY=shared-secret-for-webhook-header
WHATSAPP_APP_SECRET=meta-app-secret-if-using-meta
```

Compatibility notes:

- `EVOLUTION_API_URL` and `EVOLUTION_API_KEY` are supported as aliases for `WHATSAPP_API_URL` and `WHATSAPP_API_KEY`.

## Development

```bash
pnpm install
pnpm dev
```

Build and run:

```bash
pnpm build
pnpm start
```

## Webhook Setup

Configure your provider to send webhooks to:

`POST https://your-whatsapp-brain.railway.app/webhook/whatsapp`

If `WHATSAPP_WEBHOOK_API_KEY` is configured, include header:

`x-webhook-key: <value>`

## API Endpoints

- `GET /health` - Health check with DB/provider status
- `POST /webhook/whatsapp` - Webhook receiver
- `GET /webhook/whatsapp` - Meta verification (when called with hub.* query params) or status output

## AI tools

The agent uses these function-call tools (see `src/ai/prompts.ts`):

- `consultar_inventario`
- `calcular_envio`
- `crear_venta_pendiente`

