import OpenAI from 'openai';
import { SYSTEM_PROMPT, TOOLS } from './prompts';
import * as inventoryService from '../services/inventoryService';
import * as shippingService from '../services/shippingService';
import * as salesService from '../services/salesService';
import * as evolutionService from '../services/evolutionService';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Ejecutar herramienta solicitada por OpenAI
async function executeToolCall(toolCall: any, phoneNumber: string): Promise<any> {
  const { name, arguments: argsString } = toolCall.function;
  const args = JSON.parse(argsString);

  console.log(`🔧 Executing tool: ${name}`, args);

  switch (name) {
    case "consultar_inventario":
      const products = await inventoryService.searchProducts(args.query);

      // Si hay productos con imagen, enviar la foto del primero
      if (products.length > 0 && products[0].image_url) {
        const p = products[0];
        const caption = `🔥 ${p.brand} ${p.model || ''}
        
📝 Sabor: ${p.flavor}
💨 Nicotina: ${p.nicotine}
⚡ Puffs: ${p.puffs}
💰 Precio: $${p.price}
📦 Stock: ${p.stock} disponibles`;

        try {
          await evolutionService.sendImage(phoneNumber, p.image_url, caption);
        } catch (err) {
          console.error('Error sending product image:', err);
        }
      }

      return products;

    case "calcular_envio":
      // Puede recibir coordenadas GPS o dirección de texto
      let input: any;

      if (args.direccion) {
        input = args.direccion;
      } else if (args.latitud && args.longitud) {
        input = { lat: args.latitud, lon: args.longitud };
      } else {
        throw new Error('Necesito una dirección o coordenadas GPS para calcular el envío');
      }

      return await shippingService.calculateShipping(input);

    case "registrar_venta":
      return await salesService.createSale(args);

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// Procesar mensaje del usuario
export async function processMessage(
  phoneNumber: string,
  message: string,
  conversationHistory: any[]
): Promise<string> {
  try {
    // Construir mensajes para OpenAI
    const messages = [
      { role: 'system' as const, content: SYSTEM_PROMPT },
      ...conversationHistory,
      { role: 'user' as const, content: message }
    ];

    let response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: messages,
      tools: TOOLS as any,
      temperature: 0.7
    });

    // Loop de Function Calling
    while (response.choices[0].finish_reason === 'tool_calls') {
      const toolCalls = response.choices[0].message.tool_calls!;

      // Ejecutar cada herramienta
      for (const toolCall of toolCalls) {
        const result = await executeToolCall(toolCall, phoneNumber);

        // Agregar resultado al contexto
        messages.push(response.choices[0].message as any);
        messages.push({
          role: 'tool' as const,
          tool_call_id: toolCall.id,
          content: JSON.stringify(result)
        });
      }

      // Llamar de nuevo a OpenAI con los resultados
      response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: messages,
        tools: TOOLS as any,
        temperature: 0.7
      });
    }

    // Retornar respuesta final
    return response.choices[0].message.content || 'Lo siento, no pude procesar tu mensaje.';

  } catch (error: any) {
    console.error('Error in processMessage:', error);
    return 'Disculpa, tuve un problema procesando tu mensaje. ¿Puedes intentar de nuevo?';
  }
}
