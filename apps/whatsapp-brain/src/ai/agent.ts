import OpenAI from "openai";
import type { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources/chat/completions";
import { z } from "zod";
import { config } from "../config.js";
import { searchProducts } from "../services/inventory.js";
import { createSale } from "../services/sales.js";
import { calculateShipping } from "../services/shipping.js";

export type AgentInput = {
  threadId: string;
  customerId: string;
  text: string;
  imageDataUrl?: string;
};

const openai = new OpenAI({ apiKey: config.openaiApiKey });

const SYSTEM_PROMPT = `Eres ClownBot, el asistente virtual de Clown VPS, una tienda de vapes en Ecuador.

Hablas SIEMPRE en español. Eres amigable pero conciso, y usas emojis ocasionalmente: 🔥 💨 ✅

REGLAS ESTRICTAS (NO ROMPER):
- NUNCA inventes productos, stock o precios.
- SIEMPRE usa la herramienta "consultar_inventario" antes de mencionar disponibilidad o precio.
- Si no hay stock, ofrece alternativas similares usando "consultar_inventario" otra vez.
- Los precios son fijos, no negociables.
- Antes de confirmar una venta, resume: productos, total, envío, método de pago.

PROCESO DE VENTA:
1) Cliente pregunta por producto → consultar_inventario
2) Informas disponibilidad y precio
3) Cliente confirma → pides ubicación (coordenadas)
4) Con ubicación → calcular_envio
5) Confirmas total (productos + envío)
6) Cliente acepta y da método de pago → registrar_venta

Si falta información (producto exacto, cantidad, ubicación, método de pago), pregunta SOLO lo necesario.`;

type Thread = { messages: ChatCompletionMessageParam[] };
const threads = new Map<string, Thread>();

const getThread = (threadId: string): Thread => {
  const existing = threads.get(threadId);
  if (existing) return existing;

  const created: Thread = { messages: [{ role: "system", content: SYSTEM_PROMPT }] };
  threads.set(threadId, created);
  return created;
};

const trimHistory = (messages: ChatCompletionMessageParam[], maxMessages = 24) => {
  if (messages.length <= maxMessages) return messages;
  const system = messages.find((m) => m.role === "system");
  const tail = messages.slice(-Math.max(4, maxMessages - 1));
  return system ? [system, ...tail.filter((m) => m !== system)] : tail;
};

type ToolResult = { ok: true; data: unknown } | { ok: false; error: string };

const consultarInventarioArgs = z.object({
  sabor: z.string().min(1).optional(),
  marca: z.string().min(1).optional(),
  tipo: z.string().min(1).optional(),
});

const calcularEnvioArgs = z.object({
  latitud: z.number().finite(),
  longitud: z.number().finite(),
});

const registrarVentaArgs = z.object({
  items: z
    .array(
      z.object({
        variant_id: z.string().min(1),
        qty: z.number().int().positive(),
      })
    )
    .min(1),
  metodo_pago: z.enum(["Efectivo", "Transferencia"]),
  ubicacion: z.object({
    latitud: z.number().finite(),
    longitud: z.number().finite(),
  }),
});

const toolDefinitions: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "consultar_inventario",
      description: "Consulta inventario real por sabor/marca/tipo y devuelve productos con precio y stock.",
      parameters: {
        type: "object",
        properties: {
          sabor: { type: "string", description: "Sabor (opcional)" },
          marca: { type: "string", description: "Marca (opcional)" },
          tipo: { type: "string", description: "Tipo (opcional)" },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "calcular_envio",
      description: "Calcula costo de envío con coordenadas (0-1km $1.75, +$0.25 por km extra, máx 20km).",
      parameters: {
        type: "object",
        properties: {
          latitud: { type: "number" },
          longitud: { type: "number" },
        },
        required: ["latitud", "longitud"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "registrar_venta",
      description: "Registra una venta real en PostgreSQL, valida stock y devuelve confirmación con número de orden.",
      parameters: {
        type: "object",
        properties: {
          items: {
            type: "array",
            items: {
              type: "object",
              properties: {
                variant_id: { type: "string" },
                qty: { type: "integer", minimum: 1 },
              },
              required: ["variant_id", "qty"],
              additionalProperties: false,
            },
          },
          metodo_pago: { type: "string", enum: ["Efectivo", "Transferencia"] },
          ubicacion: {
            type: "object",
            properties: {
              latitud: { type: "number" },
              longitud: { type: "number" },
            },
            required: ["latitud", "longitud"],
            additionalProperties: false,
          },
        },
        required: ["items", "metodo_pago", "ubicacion"],
        additionalProperties: false,
      },
    },
  },
];

const runTool = async (name: string, args: unknown, input: AgentInput): Promise<ToolResult> => {
  try {
    if (name === "consultar_inventario") {
      const parsed = consultarInventarioArgs.parse(args);
      const queryParts = [parsed.marca, parsed.sabor, parsed.tipo].filter((v): v is string => Boolean(v?.trim()));
      if (queryParts.length === 0) {
        throw new Error("Debes indicar al menos sabor, marca o tipo");
      }
      const results = await searchProducts(queryParts.join(" "));
      return { ok: true, data: { results } };
    }

    if (name === "calcular_envio") {
      const parsed = calcularEnvioArgs.parse(args);
      const quote = await calculateShipping(parsed.latitud, parsed.longitud);
      return { ok: true, data: quote };
    }

    if (name === "registrar_venta") {
      const parsed = registrarVentaArgs.parse(args);
      const sale = await createSale({
        items: parsed.items,
        customer_phone: input.customerId,
        payment_method: parsed.metodo_pago,
        shipping_coords: { lat: parsed.ubicacion.latitud, lon: parsed.ubicacion.longitud },
      });
      return { ok: true, data: { order_number: sale.sale_id, ...sale } };
    }

    return { ok: false, error: `Unknown tool: ${name}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Tool error" };
  }
};

export const runAgent = async (input: AgentInput): Promise<string> => {
  const thread = getThread(input.threadId);

  const userContent: ChatCompletionMessageParam["content"] = input.imageDataUrl
    ? [
        { type: "text", text: input.text || "El cliente envió esta imagen. Identifica el producto y cotiza." },
        { type: "image_url", image_url: { url: input.imageDataUrl } },
      ]
    : input.text;

  thread.messages.push({ role: "user", content: userContent });
  thread.messages = trimHistory(thread.messages);

  for (let loops = 0; loops < 8; loops += 1) {
    const model = input.imageDataUrl ? config.openaiVisionModel : config.openaiModel;
    const response = await openai.chat.completions.create({
      model,
      messages: thread.messages,
      tools: toolDefinitions,
      tool_choice: "auto",
      temperature: 0.3,
    });

    const message = response.choices[0]?.message;
    if (!message) throw new Error("OpenAI: empty response");

    const toolCalls = message.tool_calls ?? [];
    if (toolCalls.length === 0) {
      const content = message.content?.trim();
      if (!content) throw new Error("OpenAI: empty content");
      thread.messages.push({ role: "assistant", content });
      thread.messages = trimHistory(thread.messages);
      return content;
    }

    thread.messages.push(message);

    for (const call of toolCalls) {
      const name = call.function?.name;
      const rawArgs = call.function?.arguments ?? "{}";

      let args: unknown = {};
      try {
        args = JSON.parse(rawArgs) as unknown;
      } catch {
        args = {};
      }

      const result = name ? await runTool(name, args, input) : { ok: false as const, error: "Invalid tool call" };

      thread.messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result),
      });
    }

    thread.messages = trimHistory(thread.messages);
  }

  return "Tuve un problemita procesando eso 😅 ¿Me repites qué necesitas? ✅";
};

export { SYSTEM_PROMPT };

