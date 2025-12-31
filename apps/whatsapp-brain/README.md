# @clownvaps/whatsapp-brain

AI-powered WhatsApp bot for ClownVPS - GPT-4o with Function Calling for automated sales.

## Features

- 🤖 **GPT-4o AI Agent** - Natural language understanding
- 🔧 **Function Calling** - Automated inventory lookup, shipping calculation, sale processing
- 💬 **Conversation Memory** - Maintains context per user (30min timeout)
- 📍 **Location Support** - Calculates shipping from WhatsApp location messages
- 💰 **Transactional Sales** - Automatic inventory updates with rollback on failure
- 🔌 **Evolution API** - WhatsApp Business integration

## Environment Variables

```env
# Database
DATABASE_URL=postgresql://user:password@host.neon.tech:5432/dbname?sslmode=require

# OpenAI (uses GPT-4o)
OPENAI_API_KEY=sk-your-api-key-here

# Evolution API
EVOLUTION_API_URL=https://your-evolution-api.railway.app
EVOLUTION_API_KEY=your-evolution-api-key
EVOLUTION_INSTANCE=clownvps-bot

# Server
PORT=3001
NODE_ENV=development

# Tenant
TENANT_ID=00000000-0000-0000-0000-000000000001
BRANCH_ID=00000000-0000-0000-0000-000000000001

# Store Location (for shipping calculation)
STORE_LAT=-0.1807
STORE_LON=-78.4678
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

## Webhook Setup

Configure Evolution API to send webhooks to:
```
POST https://your-whatsapp-brain.railway.app/webhook/whatsapp
```

## API Endpoints

### Health
- `GET /health` - Server health check with service status

### Webhooks
- `POST /webhook/whatsapp` - Evolution API webhook receiver
- `GET /webhook/whatsapp` - Webhook status check

## AI Tools

The bot has access to these functions:

1. **consultar_inventario** - Search products by brand, flavor, or type
2. **calcular_envio** - Calculate shipping cost from GPS coordinates
3. **registrar_venta** - Process sale with inventory update

## Conversation Flow

1. User asks about products → Bot searches inventory
2. User confirms purchase → Bot asks for location
3. User shares location → Bot calculates shipping
4. User selects payment method → Bot confirms order
5. User confirms → Bot processes sale

## Railway Deployment

1. Connect repository to Railway
2. Set all environment variables
3. Configure Evolution API webhook URL
4. Deploy!

```bash
railway link
railway up
```
