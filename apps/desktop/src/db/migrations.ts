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
];
