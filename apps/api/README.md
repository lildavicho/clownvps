# @clownvaps/api

REST API for ClownVPS POS System - Connects the desktop application with Neon PostgreSQL.

## Features

- **Products**: CRUD operations, search by name/brand/flavor
- **Inventory**: Stock management, low stock alerts, availability checks
- **Sales**: Transactional sales with automatic inventory updates
- **Reports**: Sales analytics, top products, payment method breakdown

## Environment Variables

```env
DATABASE_URL=postgresql://user:password@host.neon.tech:5432/dbname?sslmode=require
PORT=3000
NODE_ENV=development
TENANT_ID=00000000-0000-0000-0000-000000000001
BRANCH_ID=00000000-0000-0000-0000-000000000001
```

## Development

```bash
# Install dependencies
pnpm install

# Start development server
pnpm dev

# Build for production
pnpm build

# Start production server
pnpm start
```

## API Endpoints

### Health
- `GET /health` - Server health check

### Products
- `GET /api/products` - List all products with variants
- `GET /api/products?q=search` - Search products
- `GET /api/products/:id` - Get single product
- `POST /api/products` - Create product with variant

### Inventory
- `GET /api/inventory` - Get inventory with product details
- `GET /api/inventory/low-stock` - Get low stock items
- `PUT /api/inventory/:variantId` - Update stock
- `POST /api/inventory/check` - Check availability

### Sales
- `GET /api/sales` - List sales (paginated)
- `GET /api/sales/:id` - Get sale details
- `POST /api/sales` - Create sale (transactional)
- `POST /api/sales/:id/cancel` - Cancel sale

### Reports
- `GET /api/reports/sales?from=YYYY-MM-DD&to=YYYY-MM-DD` - Sales report
- `GET /api/reports/dashboard` - Dashboard summary

## Request Examples

### Create Sale
```json
POST /api/sales
{
  "customer_phone": "0999999999",
  "items": [
    { "variant_id": "uuid-here", "qty": 2, "price": 28.00 }
  ],
  "payments": [
    { "method": "efectivo", "amount": 56.00 }
  ],
  "discount": 0,
  "shipping": 0
}
```

## Railway Deployment

1. Connect your repository to Railway
2. Set environment variables in Railway dashboard
3. Railway will auto-detect and build the service

```bash
# Railway CLI
railway link
railway up
```
