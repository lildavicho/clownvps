# ClownVPS Architecture

This document describes the high-level architecture and the security/offline-first design decisions implemented in this repository.

## Components

```
                      (Push notifications)
                           Firebase FCM
                                ^
                                |
Desktop (Electron + React)  <----+---->  API (Express + TS + Socket.IO)  <---->  Neon PostgreSQL
  - Offline-first cache                - JWT + RBAC + audit logs                - Multi-tenant schema
  - sql.js SQLite persisted            - RLS context via set_config             - RLS policies (tenant scoped)
  - Sync queue + backoff               - Real-time events (Socket.IO)           - Pending sales workflow
                                ^
                                |
                       WhatsApp Brain (Express + TS)
                         - Webhook receiver (Evolution/Meta)
                         - Optional auto-replies (disabled by default)
                         - OpenAI function calling for inventory/shipping
                         - Creates pending sales via API (fallback: DB)
                         - Conversation persistence
```

## Multi-tenancy and security model

### Tenant isolation

All tenant-scoped API routes run behind `tenantAuth`:

- Validates `Authorization: Bearer <jwt>`
- Enforces tenant subscription validity
- Binds Postgres runtime parameters using `set_config`:
  - `app.tenant_id`
  - `app.user_id`
  - `app.role`

Row-Level Security (RLS) policies can then rely on these settings. This reduces the risk of cross-tenant data access even in the presence of query mistakes.

### RBAC

Authorization is enforced by `authorize(...)` middleware:

- Loads permissions for the user role (and user overrides)
- Checks that the user has at least one of the required permission slugs
- `super_admin` is treated as a bypass role (`'*'`)

### Audit logging

Security-relevant actions are recorded into `public.audit_logs` through `apps/api/src/utils/auditLogger.ts`.

Integrations include (non-exhaustive):

- Customer CRUD
- User CRUD + role/permission changes
- Inventory adjustments
- Sales creation/cancellation

The audit log captures tenant, user, action type, entity, and metadata including IP address and user agent.

### Webhook security (WhatsApp Brain)

`apps/whatsapp-brain` exposes `POST /webhook/whatsapp`.

Security controls:

- `WHATSAPP_WEBHOOK_API_KEY`: requires header `x-webhook-key` for webhook requests (recommended for Evolution provider).
- `WHATSAPP_APP_SECRET`: verifies Meta Cloud API signatures via `x-hub-signature-256`.

Operational control:

- `WHATSAPP_AUTOREPLY_ENABLED` defaults to `false`. When disabled, inbound messages are persisted but no automated replies are sent.

## Offline-first design (Desktop)

### Local database

The desktop app uses `sql.js` (SQLite in WASM) with persistence to disk via Electron IPC.

Core tables (see `apps/desktop/src/lib/db/localDB.ts`):

- `products_cache`, `categories_cache`, `customers_cache`
- `inventory_cache`
- `sales_pending_sync`
- `sync_queue`
- `sync_metadata`

### Sync engine

`apps/desktop/src/lib/sync/syncEngine.ts` implements:

- Connectivity detection: `navigator.onLine` + `/health` ping
- Periodic sync every 30 seconds when online
- Immediate sync on reconnect
- Per-item exponential backoff (max 5 attempts)
- Priority order:
  1. pending sales created offline
  2. queued operations (generic)
  3. inventory cache refresh
  4. product cache refresh
  5. categories and customers cache refresh

### Conflict resolution

Conflict handling lives in `apps/desktop/src/lib/sync/conflictResolver.ts`.

Default strategy is last-write-wins where timestamps are available. For datasets without reliable timestamps, remote-wins is used to keep the client aligned with server state.

## Sales flows

### Normal POS sale (desktop)

1. Desktop creates a sale via `POST /api/sales`.
2. API validates permissions, creates sale + items + payment records, updates inventory, logs audit.
3. API emits `inventory-updated` via Socket.IO.

### Offline sale (desktop)

1. Desktop stores the sale in `sales_pending_sync` locally.
2. When online, sync engine replays the sale to `POST /api/sales`.
3. On success, local record is marked as synced.

### WhatsApp pending sale (human approval)

1. WhatsApp Brain ingests inbound messages and (optionally) generates responses using the AI agent.
2. When the user confirms an order, the bot calls `crear_venta_pendiente` tool.
3. Bot creates the pending sale via `POST /api/pending-sales` (protected by `PENDING_SALES_API_KEY` when configured).
4. API stores the record in `pending_sales`, emits:
   - Socket.IO `new-pending-sale`
   - push notifications to registered admin devices
5. Desktop shows pending sales and an admin confirms:
   - `POST /api/pending-sales/:id/confirm` (creates sale, deducts stock, logs audit, emits `sale-confirmed`)
   - or `POST /api/pending-sales/:id/cancel`

## Real-time events

The API runs Socket.IO on the same port as HTTP (`apps/api/src/websockets/syncServer.ts`).

Rooms:

- `admins`
- `tenant-{tenantId}`
- `branch-{branchId}`

Events:

- `new-pending-sale`
- `inventory-updated`
- `stock-low`
- `sale-confirmed`
- `sale-cancelled`
- `product-created`

## Deployment notes

This repository contains build scripts for local development and manual deployment. Automated deployment workflows are intentionally not enabled by default.

Recommended practices:

- Store secrets in the hosting provider secret manager (never commit `.env`).
- Restrict CORS origins in production (`CORS_ORIGINS`).
- Configure webhook authentication (`WHATSAPP_WEBHOOK_API_KEY` and/or `WHATSAPP_APP_SECRET`).
- Configure `JWT_SECRET` with a strong random value.

## Data handling and privacy notes

This system processes and stores operational data that can include personal information (PII), depending on usage:

- Customer identifiers: phone number, name, delivery address and coordinates (when provided).
- WhatsApp content: inbound message text and optional metadata (provider payloads), if conversation persistence is enabled.
- Audit log metadata: IP address and user agent (from the API).

Storage locations:

- PostgreSQL (Neon): primary source of truth (sales, inventory, customers, users, pending sales, audit logs).
- Desktop local DB (sql.js): local caches and unsynced operations to support offline mode.

Retention:

- The repository does not enforce retention or deletion policies by default.
- If required, implement retention at the database level (scheduled jobs, partitioning, or archival workflows) and define it in your operating procedures.

Automation controls:

- WhatsApp auto-replies are disabled by default (`WHATSAPP_AUTOREPLY_ENABLED=false`).
- When disabled, inbound messages can still be persisted for audit/traceability without sending automated responses.
