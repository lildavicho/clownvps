-- 0012_whatsapp_conversations.sql - Persistent WhatsApp conversation history

create table if not exists public.whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  phone text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_conversations_tenant_phone_unique unique (tenant_id, phone)
);

create table if not exists public.whatsapp_conversation_messages (
  id bigserial primary key,
  conversation_id uuid not null references public.whatsapp_conversations(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  phone text not null,
  role text not null,
  content text not null,
  provider text,
  message_id text,
  payload_jsonb jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_conversation_messages_tenant_phone_idx
  on public.whatsapp_conversation_messages(tenant_id, phone, created_at desc);

do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at' and pronamespace = 'public'::regnamespace) then
    drop trigger if exists set_updated_at_whatsapp_conversations on public.whatsapp_conversations;
    create trigger set_updated_at_whatsapp_conversations
    before update on public.whatsapp_conversations
    for each row execute function public.set_updated_at();
  end if;
end $$;

alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_conversations force row level security;
alter table public.whatsapp_conversation_messages enable row level security;
alter table public.whatsapp_conversation_messages force row level security;

drop policy if exists whatsapp_conversations_select on public.whatsapp_conversations;
create policy whatsapp_conversations_select on public.whatsapp_conversations
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists whatsapp_conversations_insert on public.whatsapp_conversations;
create policy whatsapp_conversations_insert on public.whatsapp_conversations
for insert
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

drop policy if exists whatsapp_conversations_update on public.whatsapp_conversations;
create policy whatsapp_conversations_update on public.whatsapp_conversations
for update
using (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
)
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

drop policy if exists whatsapp_conversation_messages_select on public.whatsapp_conversation_messages;
create policy whatsapp_conversation_messages_select on public.whatsapp_conversation_messages
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists whatsapp_conversation_messages_insert on public.whatsapp_conversation_messages;
create policy whatsapp_conversation_messages_insert on public.whatsapp_conversation_messages
for insert
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

