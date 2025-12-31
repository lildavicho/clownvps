-- 0005_whatsapp.sql - WhatsApp inbound + thread metadata

create table if not exists public.inbound_messages (
  message_id text primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  phone text not null,
  payload_jsonb jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now()
);

alter table public.whatsapp_threads
  add column if not exists last_seen_at timestamptz;

create index if not exists inbound_messages_tenant_phone_idx
  on public.inbound_messages(tenant_id, phone, received_at desc);

create index if not exists whatsapp_threads_tenant_phone_idx
  on public.whatsapp_threads(tenant_id, phone);

alter table public.inbound_messages enable row level security;
alter table public.inbound_messages force row level security;

drop policy if exists inbound_messages_select on public.inbound_messages;
create policy inbound_messages_select on public.inbound_messages
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists inbound_messages_insert on public.inbound_messages;
create policy inbound_messages_insert on public.inbound_messages
for insert
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);
