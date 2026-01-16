export type Migration = {
  version: number;
  name: string;
  sql: string;
};

export const migrations: Migration[] = [
  {
    version: 1,
    name: "init",
    sql: `
      create table if not exists products (
        id text primary key,
        tenant_id text,
        name text not null,
        description text,
        active integer not null default 1,
        created_at text not null
      );

      create table if not exists product_variants (
        id text primary key,
        tenant_id text,
        product_id text not null,
        sku text,
        attributes_json text not null default '{}',
        price real not null,
        cost real not null default 0,
        active integer not null default 1,
        created_at text not null
      );

      create table if not exists barcodes (
        id text primary key,
        tenant_id text,
        variant_id text not null,
        code text not null,
        active integer not null default 1
      );

      create table if not exists inventory (
        id text primary key,
        tenant_id text,
        branch_id text not null,
        variant_id text not null,
        stock real not null default 0,
        updated_at text not null
      );

      create table if not exists inventory_movements (
        id text primary key,
        tenant_id text,
        branch_id text not null,
        variant_id text not null,
        type text not null,
        qty real not null,
        ref_type text,
        ref_id text,
        created_at text not null
      );

      create table if not exists customers (
        id text primary key,
        tenant_id text,
        name text not null,
        phone text,
        address_json text
      );

      create table if not exists sales (
        id text primary key,
        tenant_id text,
        branch_id text not null,
        customer_id text,
        subtotal real not null,
        discount real not null,
        tax real not null,
        total real not null,
        status text not null,
        created_at text not null
      );

      create table if not exists sale_items (
        id text primary key,
        tenant_id text,
        sale_id text not null,
        variant_id text not null,
        qty real not null,
        price real not null,
        line_total real not null
      );

      create table if not exists payments (
        id text primary key,
        tenant_id text,
        sale_id text not null,
        method text not null,
        amount real not null,
        reference text,
        created_at text not null
      );

      create table if not exists outbox (
        id text primary key,
        type text not null,
        payload_json text not null,
        created_at text not null,
        sent_at text,
        retries integer not null default 0
      );

      create table if not exists local_meta (
        key text primary key,
        value text,
        updated_at text not null
      );
    `,
  },
  {
    version: 2,
    name: "indexes",
    sql: `
      create unique index if not exists idx_inventory_unique
        on inventory(tenant_id, branch_id, variant_id);
    `,
  },
  {
    version: 3,
    name: "offline_cache_tables",
    sql: `
      create table if not exists products_cache (
        id text primary key,
        data text not null,
        last_synced integer not null
      );

      create table if not exists categories_cache (
        id text primary key,
        data text not null,
        last_synced integer not null
      );

      create table if not exists customers_cache (
        id text primary key,
        data text not null,
        last_synced integer not null
      );

      create table if not exists inventory_cache (
        variant_id text primary key,
        stock real not null,
        last_synced integer not null
      );

      create table if not exists sales_pending_sync (
        id text primary key,
        data text not null,
        created_at integer not null,
        synced integer not null default 0,
        sync_attempts integer not null default 0,
        last_error text,
        priority integer not null default 1
      );

      create table if not exists sync_queue (
        id text primary key,
        operation text not null,
        endpoint text not null,
        method text not null,
        payload text not null,
        created_at integer not null,
        synced integer not null default 0,
        sync_attempts integer not null default 0,
        priority integer not null default 1,
        last_error text
      );

      create table if not exists sync_metadata (
        key text primary key,
        value text not null,
        updated_at integer not null
      );

      create index if not exists idx_sales_pending_sync_unsynced on sales_pending_sync(synced, priority, created_at);
      create index if not exists idx_sync_queue_unsynced on sync_queue(synced, priority, created_at);
    `,
  },
];
