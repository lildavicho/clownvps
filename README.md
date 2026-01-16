# ClownVPS

ClownVPS is a multi-tenant point-of-sale (POS) system for retail stores. This repository contains a monorepo with:

- `apps/api`: Express + TypeScript REST API backed by Neon PostgreSQL (multi-tenant, RBAC, RLS).
- `apps/desktop`: Electron + React desktop application (offline-first with local SQLite via `sql.js`).
- `apps/whatsapp-brain`: WhatsApp integration server (Evolution API + OpenAI function calling) that records inbound messages and can optionally auto-reply.

Important: WhatsApp auto-replies are disabled by default. The system can be operated in "ingest-only" mode where messages are persisted but no automated replies are sent.

## Repository layout

```
.
├── apps/
│   ├── api/
│   ├── desktop/
│   └── whatsapp-brain/
├── db/
│   ├── migrate.ts
│   └── migrations/
└── packages/
```

## Prerequisites

- Node.js 20.x
- pnpm 10+
- A PostgreSQL database (Neon recommended) with SSL enabled
- Windows build tools (only required to build the Windows installer for `apps/desktop`)

## Quickstart (development)

1) Install dependencies

```bash
pnpm install
```

2) Configure environment variables

Create and fill these files (do not commit secrets):

- `apps/api/.env`
- `apps/desktop/.env`
- `apps/whatsapp-brain/.env`

Minimum keys (values omitted intentionally):

- API (`apps/api/.env`)
  - `DATABASE_URL`
  - `JWT_SECRET`
  - `TENANT_ID`
  - `BRANCH_ID`
  - `PORT` (optional)
  - `CORS_ORIGINS` (optional)
  - Firebase (optional): `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
  - ImageKit (optional): `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT`

- Desktop (`apps/desktop/.env`)
  - `VITE_API_URL`
  - `VITE_TENANT_ID`
  - Firebase (optional): `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_VAPID_KEY`
  - ImageKit (optional): `VITE_IMAGEKIT_PUBLIC_KEY`, `VITE_IMAGEKIT_URL_ENDPOINT`

- WhatsApp Brain (`apps/whatsapp-brain/.env`)
  - `DATABASE_URL`
  - `OPENAI_API_KEY`
  - Evolution API: `WHATSAPP_API_URL`, `WHATSAPP_API_KEY` (if required by your Evolution provider)
  - `TENANT_ID`, `BRANCH_ID`
  - `PORT` (optional)
  - Automation controls (optional, see below): `WHATSAPP_AUTOREPLY_ENABLED`, `WHATSAPP_WEBHOOK_API_KEY`

3) Run database migrations

```bash
pnpm db:migrate
```

4) Start all services

```bash
pnpm dev
```

Or individually:

```bash
pnpm dev:api
pnpm dev:desktop
pnpm dev:whatsapp
```

## Desktop (offline-first)

The desktop app is designed to work without connectivity:

- Local storage: SQLite via `sql.js` (WASM) persisted to disk through Electron IPC.
- Caches: products, categories, customers, inventory.
- Durable sync queue: operations are queued locally and replayed when online.
- Sync engine: periodic sync (30s) + immediate sync on reconnect, with exponential backoff per item.
- Conflict policy: last-write-wins (where timestamps are available) with a dedicated resolver module.

Key files:

- `apps/desktop/src/lib/db/localDB.ts`
- `apps/desktop/src/lib/sync/syncEngine.ts`
- `apps/desktop/src/lib/sync/conflictResolver.ts`

## WhatsApp (no automation by default)

WhatsApp Brain exposes `POST /webhook/whatsapp` and supports two provider payloads:

- Evolution API: webhook payload parsed by `apps/whatsapp-brain/src/whatsapp.ts`.
- Meta Cloud API: `object = whatsapp_business_account` payload shape.

Security controls:

- `WHATSAPP_WEBHOOK_API_KEY`: if set, requests must include header `x-webhook-key` with the same value.
- `WHATSAPP_APP_SECRET`: if set, Meta requests are verified using `x-hub-signature-256`.

Automation controls:

- `WHATSAPP_AUTOREPLY_ENABLED=false` (default): inbound messages are persisted, but the bot does not send replies.
- `WHATSAPP_AUTOREPLY_ENABLED=true`: the bot generates replies using the AI agent and sends them via the configured provider.

Conversation persistence:

- Migration: `db/migrations/0012_whatsapp_conversations.sql`
- Service: `apps/whatsapp-brain/src/services/conversationService.ts`

## Building and packaging

### API

```bash
pnpm --filter @clownvaps/api build
pnpm --filter @clownvaps/api start
```

### WhatsApp Brain

```bash
pnpm --filter @clownvaps/whatsapp-brain build
pnpm --filter @clownvaps/whatsapp-brain start
```

### Desktop installer (Windows)

The desktop app uses `electron-builder` to generate a Windows NSIS installer.

```bash
pnpm --filter @clownvaps/desktop dist
```

Artifacts are generated under `apps/desktop/release/`.

## Testing

Typecheck:

```bash
pnpm typecheck
```

Unit tests:

```bash
pnpm --filter @clownvaps/api test
pnpm --filter @clownvaps/desktop test
pnpm --filter @clownvaps/whatsapp-brain test
```

Desktop E2E (Playwright):

```bash
pnpm --filter @clownvaps/desktop test:e2e
```

Note: Playwright may require installing browsers first:

```bash
pnpm --filter @clownvaps/desktop exec playwright install
```

## Documentation

- `docs/API.md`
- `docs/ARCHITECTURE.md`
