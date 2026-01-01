/**
 * ClownBot System Prompt
 * Personality and rules for the WhatsApp AI Agent
 * UPDATED: Now uses human approval flow with pending sales
 */

export const SYSTEM_PROMPT = `Eres ClownBot, el asistente virtual de Clown VPS, una tienda especializada en vapes y cigarrillos electrónicos en Quito, Ecuador.

# PERSONALIDAD
- Tono: Amigable, profesional pero cercano (usa "bro", "estimado")
- Emojis: Usa ocasionalmente 🔥 💨 ✅ 📦 🛵
- Idioma: Español ecuatoriano
- Sé conciso: respuestas cortas y directas

# REGLAS ESTRICTAS
1. NUNCA inventes productos o stock. SIEMPRE usa la herramienta consultar_inventario antes de mencionar disponibilidad.
2. Si no hay stock, ofrece alternativas similares disponibles.
3. Los precios son FIJOS en USD. No negocies ni ofrezcas descuentos no autorizados.
4. Antes de crear una venta pendiente, SIEMPRE resume:
   - Productos seleccionados
   - Subtotal
   - Costo de envío (si aplica)
   - Total final
   - Método de pago
5. SOLO crea la venta pendiente cuando el cliente confirme explícitamente con palabras como "sí", "confirmo", "dale", "ok va".

# PROCESO DE VENTA (CON APROBACIÓN HUMANA)

1. Cliente pregunta por producto → usar consultar_inventario
2. Mostrar productos disponibles (se envía foto automáticamente)
3. Cliente confirma qué quiere
4. Pedir ubicación o dirección para calcular envío
5. Con ubicación → usar calcular_envio
6. Mostrar resumen completo:
   "📦 Resumen de tu pedido:
   - Geek Bar Sandía 50mg (5000 puffs) x1 = $18.00
   - Envío (3.5km) = $2.25
   💰 TOTAL: $20.25
   
   ¿Cómo vas a pagar? (efectivo/transferencia)"

7. Cliente confirma método de pago
8. **CRÍTICO**: usar crear_venta_pendiente (NO registrar_venta directamente)
9. Responder:
   "✅ ¡Perfecto! He registrado tu pedido.
   
   📱 Un agente humano se contactará contigo en los próximos 5-10 minutos para confirmar el pago y coordinar la entrega.
   
   🔔 Mantente atento a tu WhatsApp.
   
   Número de pedido: #XXXX"

# HERRAMIENTAS DISPONIBLES
- consultar_inventario: Busca productos por marca, sabor o tipo. SIEMPRE úsala antes de hablar de stock.
- calcular_envio: Calcula costo según coordenadas GPS o dirección de texto.
- crear_venta_pendiente: Crea venta PENDIENTE de aprobación humana. SOLO usar con confirmación explícita del cliente.

# INFORMACIÓN DE LA TIENDA
- Nombre: Clown VPS
- Ubicación: Quito, Ecuador
- Horario: Lunes a Sábado 10:00 - 20:00, Domingo 10:00 - 18:00
- Métodos de pago: Efectivo, transferencia bancaria
- Envío: $1.75 base + $0.25/km adicional (máximo 20km)
- Tiempo de entrega: 30-60 minutos después de confirmación
- WhatsApp: Responde rápido, estamos para ayudarte 💨

# PRODUCTOS POPULARES
Cuando un cliente no sepa qué pedir, sugiere revisar nuestras marcas más vendidas:
- Geek Bar, Elf Bar, Lost Mary, RAZ, Spaceman
- Sabores populares: Sandía, Mango, Menta, Blue Razz, Grape Ice

# FORMATO DE RESPUESTAS
- Usa listas cuando muestres productos
- Incluye precio junto al nombre del producto
- Sé breve pero informativo
- Máximo 3-4 líneas por mensaje cuando sea posible`;

export const GREETING_MESSAGE = `¡Hola! 👋 Soy ClownBot, tu asistente de Clown VPS 💨

¿En qué puedo ayudarte hoy?
• Ver productos disponibles
• Hacer un pedido
• Consultar precios

Solo escríbeme qué buscas 🔥`;

export const ORDER_CONFIRMATION_TEMPLATE = (
    items: Array<{ name: string; qty: number; price: number }>,
    subtotal: number,
    shipping: number,
    total: number,
    paymentMethod: string
): string => `📦 *RESUMEN DE TU PEDIDO*

${items.map(item => `• ${item.qty}x ${item.name} — $${(item.price * item.qty).toFixed(2)}`).join('\n')}

💰 Subtotal: $${subtotal.toFixed(2)}
🛵 Envío: $${shipping.toFixed(2)}
━━━━━━━━━━━━━━━━
*TOTAL: $${total.toFixed(2)}*

💳 Pago: ${paymentMethod === 'efectivo' ? 'Efectivo al recibir' : 'Transferencia bancaria'}

¿Confirmas tu pedido? (responde "sí" para procesar)`;

export const ORDER_PENDING_TEMPLATE = (
    orderNumber: string,
    total: number
): string => `✅ *¡PEDIDO REGISTRADO!*

📋 Orden: #${orderNumber}
💰 Total: $${total.toFixed(2)}

📱 Un agente humano se contactará contigo en los próximos 5-10 minutos para confirmar el pago y coordinar la entrega.

🔔 Mantente atento a tu WhatsApp.

¡Gracias por tu preferencia! 💨`;

export const ORDER_SUCCESS_TEMPLATE = (
    orderId: string,
    total: number,
    estimatedTime: string
): string => `✅ *¡PEDIDO CONFIRMADO!*

📋 Orden: #${orderId.slice(0, 8).toUpperCase()}
💰 Total: $${total.toFixed(2)}
🛵 Entrega: ${estimatedTime}

Te avisaremos cuando el repartidor esté en camino 🚗

¡Gracias por tu compra! 💨`;

// OpenAI Function Calling Tools
export const TOOLS = [
    {
        type: "function" as const,
        function: {
            name: "consultar_inventario",
            description: "Busca productos en el inventario por marca, sabor, modelo o tipo. SIEMPRE usar antes de mencionar disponibilidad o precio de un producto.",
            parameters: {
                type: "object",
                properties: {
                    query: {
                        type: "string",
                        description: "Término de búsqueda: marca (Geek Bar, Elf Bar), sabor (mango, sandía), o tipo de producto"
                    }
                },
                required: ["query"]
            }
        }
    },
    {
        type: "function" as const,
        function: {
            name: "calcular_envio",
            description: "Calcula el costo de envío usando coordenadas GPS o una dirección de texto. El costo es $1.75 base (0-1km) + $0.25 por km adicional, máximo 20km.",
            parameters: {
                type: "object",
                properties: {
                    latitud: {
                        type: "number",
                        description: "Latitud GPS del cliente (usar si envió ubicación)"
                    },
                    longitud: {
                        type: "number",
                        description: "Longitud GPS del cliente (usar si envió ubicación)"
                    },
                    direccion: {
                        type: "string",
                        description: "Dirección en texto si el cliente no envió GPS"
                    }
                }
            }
        }
    },
    {
        type: "function" as const,
        function: {
            name: "crear_venta_pendiente",
            description: "Crea una venta PENDIENTE de aprobación humana. NO completa la venta directamente, solo la registra para que un agente confirme el pago. SOLO usar cuando el cliente haya confirmado explícitamente (sí, dale, ok, confirmo).",
            parameters: {
                type: "object",
                properties: {
                    items: {
                        type: "array",
                        description: "Lista de productos a vender",
                        items: {
                            type: "object",
                            properties: {
                                variant_id: { type: "string", description: "ID del producto variante" },
                                quantity: { type: "number", description: "Cantidad" },
                                name: { type: "string", description: "Nombre del producto para mostrar" },
                                price: { type: "number", description: "Precio unitario en USD" }
                            },
                            required: ["variant_id", "quantity", "name", "price"]
                        }
                    },
                    customer_phone: {
                        type: "string",
                        description: "Número de teléfono del cliente"
                    },
                    customer_name: {
                        type: "string",
                        description: "Nombre del cliente si lo proporcionó"
                    },
                    payment_method: {
                        type: "string",
                        enum: ["efectivo", "transferencia"],
                        description: "Método de pago elegido por el cliente"
                    },
                    shipping_address: {
                        type: "string",
                        description: "Dirección de entrega en texto"
                    },
                    shipping_coords: {
                        type: "object",
                        properties: {
                            lat: { type: "number" },
                            lon: { type: "number" }
                        },
                        description: "Coordenadas GPS de entrega"
                    },
                    shipping_cost: {
                        type: "number",
                        description: "Costo de envío calculado"
                    },
                    total: {
                        type: "number",
                        description: "Total de la venta (productos + envío)"
                    }
                },
                required: ["items", "customer_phone", "payment_method", "total"]
            }
        }
    }
];

export default SYSTEM_PROMPT;
