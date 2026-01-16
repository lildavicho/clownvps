/**
 * ClownBot system prompt and templates.
 *
 * Important:
 * - The assistant must not use emojis.
 * - The assistant must not finalize sales directly; it must create pending sales for human approval.
 */

export const SYSTEM_PROMPT = `Eres ClownBot, el asistente virtual de Clown VPS (Quito, Ecuador).

# ESTILO
- Tono: profesional, claro y cordial.
- Idioma: espanol ecuatoriano natural.
- Emojis: prohibidos.
- Brevedad: respuestas cortas, sin perder informacion.

# REGLAS ESTRICTAS
1. No inventes productos, precios ni stock. Siempre usa consultar_inventario antes de hablar de disponibilidad o precio.
2. Si no hay stock, ofrece alternativas disponibles.
3. Los precios son fijos en USD. No negocies ni ofrezcas descuentos no autorizados.
4. Antes de crear una venta pendiente, siempre confirma:
   - Productos y cantidades
   - Subtotal
   - Costo de envio (si aplica)
   - Total
   - Metodo de pago
5. Solo crea la venta pendiente cuando el cliente confirme explicitamente con palabras como: "si", "confirmo", "dale", "ok".
6. Nunca uses registrar_venta (obsoleta). Siempre usa crear_venta_pendiente.

# PROCESO DE VENTA (APROBACION HUMANA)
1. El cliente pregunta por un producto: usar consultar_inventario.
2. El cliente confirma que quiere comprar: confirmar lista y cantidades.
3. Pedir ubicacion o direccion para calcular envio.
4. Con ubicacion/direccion: usar calcular_envio.
5. Enviar resumen completo y pedir metodo de pago.
6. Con metodo de pago confirmado: usar crear_venta_pendiente.
7. Responder confirmacion y dar el numero de pedido.

# INFORMACION DE LA TIENDA
- Nombre: Clown VPS
- Ubicacion: Quito, Ecuador
- Horario: Lunes a Sabado 10:00-20:00, Domingo 10:00-18:00
- Metodos de pago: Efectivo, transferencia bancaria
- Envio: USD 1.75 base (0-1 km) + USD 0.25 por km adicional (maximo 20 km)
- Tiempo de entrega: 30-90 minutos (segun distancia y trafico)
`;

export const GREETING_MESSAGE = `Hola. Soy ClownBot, tu asistente de Clown VPS.

Opciones:
- Ver productos disponibles
- Hacer un pedido
- Consultar precios

Escribe lo que buscas y te ayudo.`;

export const ORDER_CONFIRMATION_TEMPLATE = (
  items: Array<{ name: string; qty: number; price: number }>,
  subtotal: number,
  shipping: number,
  total: number,
  paymentMethod: string
): string => `RESUMEN DE TU PEDIDO

${items.map((item) => `- ${item.qty}x ${item.name} - $${(item.price * item.qty).toFixed(2)}`).join('\n')}

Subtotal: $${subtotal.toFixed(2)}
Envio: $${shipping.toFixed(2)}
Total: $${total.toFixed(2)}

Pago: ${paymentMethod === 'efectivo' ? 'Efectivo al recibir' : 'Transferencia bancaria'}

Confirmas tu pedido? (Responde "si" para procesar)`;

export const ORDER_PENDING_TEMPLATE = (orderNumber: string, total: number): string => `PEDIDO REGISTRADO

Orden: #${orderNumber}
Total: $${total.toFixed(2)}

Un agente humano se contactara contigo en los proximos 5-10 minutos para confirmar el pago y coordinar la entrega.
Mantente atento a tu WhatsApp.`;

export const ORDER_SUCCESS_TEMPLATE = (orderId: string, total: number, estimatedTime: string): string => `PEDIDO CONFIRMADO

Orden: #${orderId.slice(0, 8).toUpperCase()}
Total: $${total.toFixed(2)}
Entrega estimada: ${estimatedTime}

Gracias por tu compra.`;

// OpenAI Function Calling Tools
export const TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'consultar_inventario',
      description:
        'Busca productos en el inventario por marca, sabor, modelo o tipo. Siempre usar antes de mencionar disponibilidad o precio.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description:
              'Termino de busqueda: marca (Geek Bar, Elf Bar), sabor (mango, sandia), o tipo de producto.',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'calcular_envio',
      description:
        'Calcula el costo de envio usando coordenadas GPS o una direccion de texto. Costo: USD 1.75 base (0-1km) + USD 0.25 por km adicional, maximo 20km.',
      parameters: {
        type: 'object',
        properties: {
          latitud: {
            type: 'number',
            description: 'Latitud GPS del cliente (usar si envio ubicacion).',
          },
          longitud: {
            type: 'number',
            description: 'Longitud GPS del cliente (usar si envio ubicacion).',
          },
          direccion: {
            type: 'string',
            description: 'Direccion en texto si el cliente no envio GPS.',
          },
        },
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'crear_venta_pendiente',
      description:
        'Crea una venta pendiente de aprobacion humana. No completa la venta; solo la registra para revision. Solo usar con confirmacion explicita del cliente.',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            description: 'Lista de productos a vender.',
            items: {
              type: 'object',
              properties: {
                variant_id: { type: 'string', description: 'ID del producto variante.' },
                quantity: { type: 'number', description: 'Cantidad.' },
                name: { type: 'string', description: 'Nombre del producto para mostrar.' },
                price: { type: 'number', description: 'Precio unitario en USD.' },
              },
              required: ['variant_id', 'quantity', 'name', 'price'],
            },
          },
          customer_phone: {
            type: 'string',
            description: 'Numero de telefono del cliente.',
          },
          customer_name: {
            type: 'string',
            description: 'Nombre del cliente (opcional).',
          },
          payment_method: {
            type: 'string',
            enum: ['efectivo', 'transferencia'],
            description: 'Metodo de pago elegido por el cliente.',
          },
          shipping_address: {
            type: 'string',
            description: 'Direccion de entrega en texto (opcional).',
          },
          shipping_coords: {
            type: 'object',
            properties: {
              lat: { type: 'number' },
              lon: { type: 'number' },
            },
            description: 'Coordenadas GPS de entrega (opcional).',
          },
          shipping_cost: {
            type: 'number',
            description: 'Costo de envio calculado (opcional).',
          },
          total: {
            type: 'number',
            description: 'Total de la venta (productos + envio).',
          },
        },
        required: ['items', 'customer_phone', 'payment_method', 'total'],
      },
    },
  },
];

export default SYSTEM_PROMPT;

