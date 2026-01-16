import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.string().optional(),

  DATABASE_URL: z.string().min(1),
  OPENAI_API_KEY: z.string().min(1),
  WHATSAPP_API_URL: z.string().optional(),
  EVOLUTION_API_URL: z.string().optional(),
  GOOGLE_MAPS_KEY: z.string().optional(),
  GOOGLE_MAPS_API_KEY: z.string().optional(),

  WHATSAPP_API_KEY: z.string().optional(),
  EVOLUTION_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().optional(),
  OPENAI_VISION_MODEL: z.string().optional(),
  ADMIN_PHONES: z.string().optional(),
  BOT_PHONE: z.string().optional(),
  STORE_LAT: z.string().optional(),
  STORE_LON: z.string().optional(),
  DEFAULT_BRANCH_ID: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid environment: ${parsed.error.message}`);
}

const whatsappApiUrlRaw = parsed.data.WHATSAPP_API_URL ?? parsed.data.EVOLUTION_API_URL ?? null;
if (!whatsappApiUrlRaw) {
  throw new Error("Missing WhatsApp provider URL. Set WHATSAPP_API_URL (or EVOLUTION_API_URL).");
}

const googleMapsKeyRaw = parsed.data.GOOGLE_MAPS_KEY ?? parsed.data.GOOGLE_MAPS_API_KEY ?? null;
const whatsappApiKeyRaw = parsed.data.WHATSAPP_API_KEY ?? parsed.data.EVOLUTION_API_KEY ?? undefined;

const normalizePhone = (value: string) => value.replace(/[^\d]/g, "");

const port = Number(parsed.data.PORT ?? 4100);
if (!Number.isFinite(port) || port <= 0) {
  throw new Error("PORT must be a positive number");
}

const storeLat = parsed.data.STORE_LAT ? Number(parsed.data.STORE_LAT) : -0.1807;
const storeLon = parsed.data.STORE_LON ? Number(parsed.data.STORE_LON) : -78.4678;
if (!Number.isFinite(storeLat) || !Number.isFinite(storeLon)) {
  throw new Error("STORE_LAT/STORE_LON must be numbers when set");
}

export const config = {
  port,

  databaseUrl: parsed.data.DATABASE_URL,
  openaiApiKey: parsed.data.OPENAI_API_KEY,
  whatsappApiUrl: whatsappApiUrlRaw.replace(/\/+$/, ""),
  whatsappApiKey: whatsappApiKeyRaw,
  googleMapsKey: googleMapsKeyRaw,

  openaiModel: parsed.data.OPENAI_MODEL ?? "gpt-4o-mini",
  openaiVisionModel: parsed.data.OPENAI_VISION_MODEL ?? "gpt-4o-mini",

  adminPhones: (parsed.data.ADMIN_PHONES ?? "")
    .split(",")
    .map((p) => normalizePhone(p.trim()))
    .filter(Boolean),
  botPhone: parsed.data.BOT_PHONE ? normalizePhone(parsed.data.BOT_PHONE) : null,

  storeLat,
  storeLon,

  defaultBranchId: parsed.data.DEFAULT_BRANCH_ID ?? null,
} as const;
