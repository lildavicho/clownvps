import OpenAI from 'openai';
import { SYSTEM_PROMPT, TOOLS } from './prompts.js';
import * as inventoryService from '../services/inventoryService.js';
import * as shippingService from '../services/shippingService.js';
import * as pendingSalesService from '../services/pendingSalesService.js';
import * as evolutionService from '../services/evolutionService.js';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

type Product = {
  brand?: string;
  model?: string;
  flavor?: string;
  nicotine?: string;
  puffs?: number;
  price: number;
  stock: number;
  image_url?: string;
};

type ToolCall = {
  id: string;
  function: {
    name: string;
    arguments: string;
  };
};

type ChatMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_call_id?: string;
};

async function executeToolCall(toolCall: ToolCall, phoneNumber: string): Promise<unknown> {
  const { name, arguments: argsString } = toolCall.function;
  const args = JSON.parse(argsString) as Record<string, unknown>;

  switch (name) {
    case 'consultar_inventario': {
      const query = typeof args.query === 'string' ? args.query : '';
      const products: Product[] = await inventoryService.searchProducts(query);

      const firstProduct = products[0];
      if (products.length > 0 && firstProduct?.image_url) {
        const imageUrl = firstProduct.image_url;
        const caption = `📦 ${firstProduct.brand ?? ''} ${firstProduct.model ?? ''}

🍓 Sabor: ${firstProduct.flavor ?? 'N/A'}
💨 Nicotina: ${firstProduct.nicotine ?? 'N/A'}
Puffs: ${firstProduct.puffs ?? 'N/A'}
💰 Precio: $${firstProduct.price}
📦 Stock: ${firstProduct.stock} disponibles`;

        try {
          await evolutionService.sendImage(phoneNumber, imageUrl, caption);
        } catch (error) {
          console.error('Error sending product image:', error);
        }
      }

      return products;
    }

    case 'calcular_envio': {
      const direccion = typeof args.direccion === 'string' ? args.direccion : null;
      const latitud = typeof args.latitud === 'number' ? args.latitud : null;
      const longitud = typeof args.longitud === 'number' ? args.longitud : null;

      let input: string | { lat: number; lon: number };
      if (direccion) {
        input = direccion;
      } else if (latitud !== null && longitud !== null) {
        input = { lat: latitud, lon: longitud };
      } else {
        throw new Error('Necesito una dirección o coordenadas GPS para calcular el envío');
      }

      return await shippingService.calculateShipping(input);
    }

    case 'crear_venta_pendiente': {
      const result = await pendingSalesService.createPendingSale({
        tenant_id: (process.env.TENANT_ID as string) || '',
        branch_id: (process.env.BRANCH_ID as string) || '',
        items: (args.items as pendingSalesService.PendingSaleItem[]) ?? [],
        customer_phone: (typeof args.customer_phone === 'string' ? args.customer_phone : null) || phoneNumber,
        customer_name: typeof args.customer_name === 'string' ? args.customer_name : undefined,
        payment_method: (args.payment_method as 'efectivo' | 'transferencia') ?? 'efectivo',
        shipping_address: typeof args.shipping_address === 'string' ? args.shipping_address : undefined,
        shipping_coords: (args.shipping_coords as { lat: number; lon: number } | undefined) ?? undefined,
        shipping_cost: typeof args.shipping_cost === 'number' ? args.shipping_cost : undefined,
        total: typeof args.total === 'number' ? args.total : 0,
        notes: typeof args.notes === 'string' ? args.notes : undefined,
      });

      return result;
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function processMessage(
  phoneNumber: string,
  message: string,
  conversationHistory: Array<{ role: string; content: string }>
): Promise<string> {
  try {
    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...conversationHistory.map((msg) => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
      })),
      { role: 'user', content: message },
    ];

    let response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: messages as unknown as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
      tools: TOOLS as unknown as OpenAI.Chat.Completions.ChatCompletionTool[],
      temperature: 0.7,
    });

    while (response.choices[0].finish_reason === 'tool_calls') {
      const toolCalls = response.choices[0].message.tool_calls as unknown as ToolCall[];

      messages.push(response.choices[0].message as unknown as ChatMessage);

      for (const toolCall of toolCalls) {
        const result = await executeToolCall(toolCall, phoneNumber);

        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify(result),
        });
      }

      response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: messages as unknown as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
        tools: TOOLS as unknown as OpenAI.Chat.Completions.ChatCompletionTool[],
        temperature: 0.7,
      });
    }

    return response.choices[0].message.content || 'Lo siento, no pude procesar tu mensaje.';
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Error in processMessage:', errorMessage);
    return 'Disculpa, tuve un problema procesando tu mensaje. ¿Puedes intentar de nuevo?';
  }
}
