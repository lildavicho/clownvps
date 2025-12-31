-- 0003_triggers_events.sql - Events + notify

create or replace function public.emit_app_event()
returns trigger
language plpgsql
as $$
declare
  payload json;
begin
  insert into public.app_events (tenant_id, branch_id, type, entity, entity_id)
  values (new.tenant_id, new.branch_id, tg_argv[0], tg_argv[1], new.id);

  payload := json_build_object(
    'tenant', new.tenant_id,
    'branch', new.branch_id,
    'type', tg_argv[0],
    'id', new.id
  );

  perform pg_notify('app_events', payload::text);
  return new;
end;
$$;

create or replace function public.emit_payment_event()
returns trigger
language plpgsql
as $$
declare
  sale_branch uuid;
  payload json;
begin
  select s.branch_id into sale_branch
  from public.sales s
  where s.id = new.sale_id;

  insert into public.app_events (tenant_id, branch_id, type, entity, entity_id)
  values (new.tenant_id, sale_branch, 'payment_created', 'payment', new.id);

  payload := json_build_object(
    'tenant', new.tenant_id,
    'branch', sale_branch,
    'type', 'payment_created',
    'id', new.id
  );

  perform pg_notify('app_events', payload::text);
  return new;
end;
$$;

drop trigger if exists trg_sales_events on public.sales;
create trigger trg_sales_events
after insert on public.sales
for each row execute function public.emit_app_event('sale_created', 'sale');

drop trigger if exists trg_inventory_movements_events on public.inventory_movements;
create trigger trg_inventory_movements_events
after insert on public.inventory_movements
for each row execute function public.emit_app_event('inventory_movement_created', 'inventory_movement');

drop trigger if exists trg_payments_events on public.payments;
create trigger trg_payments_events
after insert on public.payments
for each row execute function public.emit_payment_event();
