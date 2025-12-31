import OpenAI from 'openai';
import { SYSTEM_PROMPT, TOOLS } from './prompts.js';
import * as inventoryService from '../services/inventoryService.js';
import * as shippingService from '../services/shippingService.js';
import * as salesService from '../services/salesService.js';
import * as evolutionService from '../services/evolutionService.js';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

interface Product {
  brand?: string;
  model?: string;
  flavor?: string;
  nicotine?: string;
  puffs?: number;
  price: number;
  stock: number;
  image_url?: string;
}

// Ejecutar herramienta solicitada por OpenAI
async function executeToolCall(toolCall: any, phoneNumber: string): Promise<unknown> {
  const { name, arguments: argsString } = toolCall.function;
  const args = JSON.parse(argsString);

  console.log(`🔧 Executing tool: ${name}`, args);

  switch (name) {
    case "consultar_inventario": {
      const products: Product[] = await inventoryService.searchProducts(args.query);

      // Si hay productos con imagen, enviar la foto del primero
      const firstProduct = products[0];
      if (products.length > 0 && firstProduct?.image_url) {
        const imageUrl = firstProduct.image_url; // Type narrowed by if check
        const caption = `🔥 ${firstProduct.brand ?? ''} ${firstProduct.model ?? ''}

📝 Sabor: ${firstProduct.flavor ?? 'N/A'}
💨 Nicotina: ${firstProduct.nicotine ?? 'N/A'}
⚡ Puffs: ${firstProduct.puffs ?? 'N/A'}
💰 Precio: $${firstProduct.price}
📦 Stock: ${firstProduct.stock} disponibles`;

        try {
          await evolutionService.sendImage(phoneNumber, imageUrl, caption);
        } catch (err) {
          console.error('Error sending product image:', err);
        }
      }

      return products;
    }

    case "calcular_envio": {
      // Puede recibir coordenadas GPS o dirección de texto
      let input: string | { lat: number; lon: number };

      if (args.direccion) {
        input = args.direccion;
      } else if (args.latitud !== undefined && args.longitud !== undefined) {
        input = { lat: args.latitud, lon: args.longitud };
      } else {
        throw new Error('Necesito una dirección o coordenadas GPS para calcular el envío');
      }

      return await shippingService.calculateShipping(input);
    }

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
  conversationHistory: Array<{ role: string; content: string }>
): Promise<string> {
  try {
    // Construir mensajes para OpenAI
    const messages: Array<{ role: 'system' | 'user' | 'assistant' | 'tool'; content: string; tool_call_id?: string }> = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...conversationHistory.map(msg => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content
      })),
      { role: 'user', content: message }
    ];

    let response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: messages as any,
      tools: TOOLS as any,
      temperature: 0.7
    });

    // Loop de Function Calling
    while (response.choices[0].finish_reason === 'tool_calls') {
      const toolCalls = response.choices[0].message.tool_calls!;

      // Agregar mensaje del asistente con tool_calls
      messages.push(response.choices[0].message as any);

      // Ejecutar cada herramienta
      for (const toolCall of toolCalls) {
        const result = await executeToolCall(toolCall, phoneNumber);

        // Agregar resultado al contexto
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify(result)
        });
      }

      // Llamar de nuevo a OpenAI con los resultados
      response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: messages as any,
        tools: TOOLS as any,
        temperature: 0.7
      });
    }

    // Retornar respuesta final
    return response.choices[0].message.content || 'Lo siento, no pude procesar tu mensaje.';

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Error in processMessage:', errorMessage);
    return 'Disculpa, tuve un problema procesando tu mensaje. ¿Puedes intentar de nuevo?';
  }
}
