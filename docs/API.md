# ClownVPS API Documentation

This document describes the REST API exposed by `apps/api` and the WebSocket events emitted by `apps/api/src/websockets/syncServer.ts`.

Base URL (development): `http://localhost:3000`

## Authentication and tenant context

Most endpoints require a JWT:

- Header: `Authorization: Bearer <token>`

The token is issued by `POST /api/auth/login` and contains:

- `tenant_id`
- `user_id`
- `role`
- `branch_id` (optional)

The API enforces tenant isolation and subscription checks in `tenantAuth`:

- `401` Missing/invalid token
- `402` Subscription expired
- `403` Tenant not found or forbidden by RBAC

## Response conventions

Most endpoints return:

- Success: `{ "success": true, "data": ... }`
- Error: `{ "success": false, "error": "..." }`

Some endpoints also include `count` or `meta`.

## Health

### `GET /health`

Returns service health and DB connectivity.

## Auth

### `POST /api/auth/login`

Body:

```json
{
  "email": "admin@store.com",
  "password": "your-password",
  "tenant_id": "optional-tenant-uuid",
  "branch_id": "optional-branch-uuid"
}
```

Notes:

- If the user belongs to multiple tenants and `tenant_id` is not provided, the API returns `400` with available tenant options.

Success response:

```json
{
  "success": true,
  "token": "jwt...",
  "user": {
    "id": "uuid",
    "email": "admin@store.com",
    "full_name": "Name",
    "tenant_id": "uuid",
    "role": "store_admin",
    "branch_id": "uuid-or-null",
    "permissions": ["view_sales", "create_products"]
  }
}
```

### `POST /api/auth/register` (restricted)

This endpoint is guarded by `AUTHENTICATION_API_KEY` (header `x-api-key`). It is intended for controlled bootstrap flows.

## Branches

### `GET /api/branches`

Auth: required.

Returns branches for the current tenant.

## Products

### `GET /api/products`

Auth: required.

Query:

- `q` (optional): search string
- `active` (optional): `true|false` (defaults to `true`)
- `limit` (optional): number
- `offset` (optional): number

### `GET /api/products/:id`

Auth: required.

### `POST /api/products`

Auth: required. Permission: `create_products`.

Body:

```json
{
  "name": "Product name",
  "brand": "Brand",
  "model": "optional",
  "flavor": "Flavor",
  "nicotine": "50mg",
  "puffs": 5000,
  "price": 18.0,
  "cost": 12.0,
  "stock": 10,
  "image_url": "https://..."
}
```

On success, the API emits WebSocket event `product-created` to the tenant room.

## Categories

### `GET /api/categories`

Auth: required.

### `POST /api/categories`

Auth: required. Permission: `create_products`.

### `PUT /api/categories/:id`

Auth: required. Permission: `create_products`.

### `DELETE /api/categories/:id`

Auth: required. Permission: `create_products`.

## Inventory

### `GET /api/inventory`

Auth: required. Permission: `view_inventory`.

Query:

- `branch_id` (optional, UUID). If omitted, uses `req.branch_id`, `x-branch-id`, or `BRANCH_ID`.
- `variant_id` (optional, UUID)
- `low_stock` (optional): `true|false` (when `true`, returns items with `0 < stock <= 10`)

### `GET /api/inventory/low-stock`

Auth: required. Permission: `view_inventory`.

Query:

- `threshold` (optional): number (default `10`)

### `PUT /api/inventory/:variantId`

Auth: required. Permission: `adjust_inventory`.

Body:

```json
{ "quantity": 5, "type": "add", "reason": "manual" }
```

Notes:

- `type`: `add | subtract | set`
- When stock becomes `< 10`, the API triggers push notification and WebSocket `stock-low`.

WebSocket event: `inventory-updated` (tenant + branch rooms).

## Inventory movements

### `GET /api/inventory/movements`

Auth: required. Permission: `view_inventory`.

Query:

- `branch_id` (optional, UUID)
- `variant_id` (optional, UUID)
- `limit` (optional, 1..100)

## Sales

### `GET /api/sales`

Auth: required. Permission: `view_sales`.

Query:

- `page` (optional, number)
- `limit` (optional, number)
- `status` (optional)
- `from` (optional, YYYY-MM-DD)
- `to` (optional, YYYY-MM-DD)

### `GET /api/sales/:id`

Auth: required. Permission: `view_sales`.

### `POST /api/sales`

Auth: required. Permission: `create_sales`.

Body: validated by `createSaleSchema` (see `apps/api/src/middleware/validation.ts`).

### `POST /api/sales/:id/cancel`

Auth: required. Permission: `cancel_sales`.

Cancels a sale and restores inventory.

## Pending sales (human approval flow)

### `GET /api/pending-sales`

Auth: required. Permission: `view_sales` OR `approve_pending_sales`.

Query:

- `status` (optional, default `pending`)
- `limit` (optional, default `50`)

### `POST /api/pending-sales` (server-to-server)

This endpoint can be protected with `PENDING_SALES_API_KEY` (header `x-api-key`).

It is designed for the WhatsApp bot to create a pending sale without directly mutating inventory.

On success, the API emits WebSocket `new-pending-sale` and triggers push notifications to registered admin devices.

### `POST /api/pending-sales/:id/confirm`

Auth: required. Permission: `approve_pending_sales`.

Confirms the pending sale:

- validates stock (locks rows)
- creates a `sales` record + `sale_items`
- deducts inventory
- writes a payment record
- marks pending sale as `confirmed`
- emits WebSocket `sale-confirmed`

### `POST /api/pending-sales/:id/cancel`

Auth: required. Permission: `cancel_sales`.

Marks a pending sale as `cancelled` and emits WebSocket `sale-cancelled`.

## Customers

### `GET /api/customers`

Auth: required. Permission: `view_customers`.

Query:

- `search` (optional): search in name/phone/email
- `limit` (optional, max 200)
- `offset` (optional)

### `POST /api/customers`

Auth: required. Permission: `create_customers`.

### `PUT /api/customers/:id`

Auth: required. Permission: `edit_customers`.

### `DELETE /api/customers/:id`

Auth: required. Permission: `delete_customers`.

## Users

### `GET /api/users`

Auth: required. Permission: `view_users`.

### `POST /api/users`

Auth: required. Permission: `create_users`.

### `PUT /api/users/:id`

Auth: required. Permission: `edit_users`.

### `DELETE /api/users/:id`

Auth: required. Permission: `delete_users`.

### `PUT /api/users/:id/role`

Auth: required. Permission: `assign_roles`.

### `POST /api/users/:id/permissions`

Auth: required. Permission: `assign_roles`.

## Reports

### `GET /api/reports/dashboard`

Auth: required. Permission: `view_sales_reports` OR `view_inventory_reports`.

### `GET /api/reports/sales`

Auth: required. Permission: `view_sales_reports`.

Query:

- `from` / `to` (YYYY-MM-DD) (required)

### `GET /api/reports/top-products`

Auth: required. Permission: `view_sales_reports`.

Query:

- `from` / `to` (YYYY-MM-DD) (required)
- `limit` (optional)

### `GET /api/reports/inventory-value`

Auth: required. Permission: `view_inventory_reports`.

Query:

- `branch_id` (optional)

### `GET /api/reports/financial`

Auth: required. Permission: `view_financial_reports`.

Query:

- `from` / `to` (YYYY-MM-DD) (required)

## Devices (push notifications)

### `POST /api/admin/register-device`

Auth: required.

Registers an FCM token for the tenant in `admin_devices`.

### `POST /api/admin/register-device-public` (server-to-server)

Optional API key protection: `DEVICES_API_KEY` (header `x-api-key`).

## Uploads (ImageKit)

### `POST /api/upload/product-image`

Auth: required. Permission: `create_products`.

Multipart form-data:

- Field: `image` (JPEG/PNG/WebP, max 10MB)

Response includes:

- `url` (public ImageKit URL)
- `fileId` (ImageKit file identifier)

### `DELETE /api/upload/product-image/:fileId`

Auth: required. Permission: `delete_products`.

### `GET /api/upload/health`

Returns ImageKit configuration status.

## WebSockets (Socket.IO)

The API server exposes Socket.IO on the same port as HTTP.

Handshake auth (optional):

- If `WS_API_KEY` is set, clients must provide the key via:
  - `socket.handshake.auth.apiKey`, or
  - header `x-api-key`, or
  - query param `api_key`

Rooms:

- `admins`
- `tenant-{tenantId}`
- `branch-{branchId}`

Client events:

- `join-admins`
- `join-tenant` (payload: `tenantId`)
- `join-branch` (payload: `branchId`)

Server events:

- `new-pending-sale`
- `inventory-updated`
- `stock-low`
- `sale-confirmed`
- `sale-cancelled`
- `product-created`

