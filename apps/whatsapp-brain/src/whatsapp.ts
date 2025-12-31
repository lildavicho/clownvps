import { config } from "./config.js";

export const normalizePhone = (value: string) => value.replace(/[^\d]/g, "");

export type EvolutionInboundMessage = {
  messageId: string;
  chatId: string;
  from: string;
  fromMe: boolean;
  text: string;
  imageUrl?: string;
  imageDataUrl?: string;
  raw: unknown;
};

export const sendWhatsAppText = async (to: string, text: string) => {
  const url = config.whatsappApiUrl.includes("/message/sendText")
    ? config.whatsappApiUrl
    : `${config.whatsappApiUrl}/message/sendText`;
  const payload = { number: normalizePhone(to), text };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(config.whatsappApiKey ? { apikey: config.whatsappApiKey } : {}),
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    throw new Error(`Evolution send failed: ${response.status} ${bodyText}`);
  }
};

export const downloadAsDataUrl = async (url: string): Promise<string> => {
  const response = await fetch(url);
  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    throw new Error(`Failed to download image: ${response.status} ${bodyText}`);
  }
  const contentType = response.headers.get("content-type") ?? "image/jpeg";
  const buffer = await response.arrayBuffer();
  const base64 = Buffer.from(buffer).toString("base64");
  return `data:${contentType};base64,${base64}`;
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const getTextFromMessage = (message: Record<string, unknown>) => {
  if (typeof message.conversation === "string") return message.conversation;
  if (typeof (message.extendedTextMessage as Record<string, unknown> | undefined)?.text === "string") {
    return String((message.extendedTextMessage as Record<string, unknown>).text);
  }
  if (typeof (message.imageMessage as Record<string, unknown> | undefined)?.caption === "string") {
    return String((message.imageMessage as Record<string, unknown>).caption);
  }
  return "";
};

const getImageFromMessage = (message: Record<string, unknown>) => {
  const image = asRecord(message.imageMessage);
  if (!image) return null;

  const url = typeof image.url === "string" ? image.url : undefined;
  const mimetype = typeof image.mimetype === "string" ? image.mimetype : "image/jpeg";
  const base64 = typeof image.base64 === "string" ? image.base64 : undefined;

  if (base64) return { imageDataUrl: `data:${mimetype};base64,${base64}`, imageUrl: url };
  if (url) return { imageUrl: url };
  return null;
};

export const parseEvolutionWebhook = (payload: unknown): EvolutionInboundMessage[] => {
  const root = asRecord(payload);
  if (!root) return [];

  const data = asRecord(root.data) ?? root;
  const key = asRecord(data.key) ?? {};
  const message = asRecord(data.message) ?? asRecord(root.message) ?? {};

  const fromMe = Boolean(key.fromMe ?? data.fromMe ?? false);
  const chatId =
    typeof key.remoteJid === "string"
      ? key.remoteJid
      : typeof data.chatId === "string"
        ? data.chatId
        : typeof data.remoteJid === "string"
          ? data.remoteJid
          : "";

  const from =
    typeof key.participant === "string"
      ? key.participant
      : typeof data.from === "string"
        ? data.from
        : typeof chatId === "string"
          ? chatId
          : "";

  const messageId =
    typeof key.id === "string" ? key.id : typeof data.id === "string" ? data.id : `${Date.now()}`;

  if (!chatId || !from) return [];

  const text = getTextFromMessage(message).trim();
  const image = getImageFromMessage(message);

  return [
    {
      messageId,
      chatId,
      from: normalizePhone(from),
      fromMe,
      text,
      imageUrl: image?.imageUrl,
      imageDataUrl: image?.imageDataUrl,
      raw: payload,
    },
  ];
};
