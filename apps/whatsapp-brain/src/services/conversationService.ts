import { query } from "../config/database.js";

type PgError = { code?: unknown };

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as PgError).code;
  return code === "42P01";
}

export type ConversationRole = "user" | "assistant" | "system" | "tool";

export type ConversationMessage = {
  role: ConversationRole;
  content: string;
};

export async function getOrCreateConversationId(tenantId: string, phone: string): Promise<string | null> {
  try {
    const result = await query<{ id: string }>(
      `
        insert into public.whatsapp_conversations (tenant_id, phone)
        values ($1, $2)
        on conflict (tenant_id, phone)
        do update set updated_at = now()
        returning id
      `,
      [tenantId, phone]
    );
    return result.rows[0]?.id ?? null;
  } catch (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
}

export async function appendConversationMessage(params: {
  tenantId: string;
  phone: string;
  role: ConversationRole;
  content: string;
  provider?: string;
  messageId?: string;
  payload?: unknown;
}): Promise<void> {
  const conversationId = await getOrCreateConversationId(params.tenantId, params.phone);
  if (!conversationId) return;

  try {
    await query(
      `
        insert into public.whatsapp_conversation_messages (
          conversation_id, tenant_id, phone, role, content, provider, message_id, payload_jsonb
        ) values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
      `,
      [
        conversationId,
        params.tenantId,
        params.phone,
        params.role,
        params.content,
        params.provider ?? null,
        params.messageId ?? null,
        JSON.stringify(params.payload ?? {}),
      ]
    );
  } catch (error) {
    if (isMissingTableError(error)) return;
    throw error;
  }
}

export async function getRecentConversationMessages(params: {
  tenantId: string;
  phone: string;
  limit?: number;
}): Promise<ConversationMessage[]> {
  const limit = Math.max(1, Math.min(50, params.limit ?? 20));
  try {
    const result = await query<{ role: string; content: string }>(
      `
        select role, content
        from public.whatsapp_conversation_messages
        where tenant_id = $1 and phone = $2
        order by created_at desc
        limit $3
      `,
      [params.tenantId, params.phone, limit]
    );

    return result.rows
      .map((row) => ({
        role: row.role as ConversationRole,
        content: row.content,
      }))
      .reverse();
  } catch (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
}

export const conversationService = {
  getOrCreateConversationId,
  appendConversationMessage,
  getRecentConversationMessages,
};

export default conversationService;

