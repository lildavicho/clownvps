-- 0008_admin_devices.sql - Admin devices registered for push notifications (FCM tokens)

create table if not exists public.admin_devices (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.app_users(id) on delete set null,
  fcm_token text not null unique,
  device_name text,
  platform text,
  created_at timestamptz not null default now(),
  last_active timestamptz not null default now()
);

create index if not exists idx_admin_devices_token
  on public.admin_devices(fcm_token);

create index if not exists idx_admin_devices_active_desc
  on public.admin_devices(last_active desc);

comment on table public.admin_devices is 'Dispositivos registrados para recibir notificaciones push';

