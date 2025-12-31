export type SyncEventPayload = {
  tenant: string;
  branch: string | null;
  type: "sale_created" | "inventory_movement_created" | "payment_created";
  id: string;
};

export type SyncPullResponse = {
  ok: boolean;
  last_event_id: number | null;
  events: Array<{
    id: number;
    tenant_id: string;
    branch_id: string | null;
    type: string;
    entity: string;
    entity_id: string | null;
    created_at: string;
  }>;
  data: {
    sales: Array<Record<string, unknown>>;
    sale_items: Array<Record<string, unknown>>;
    payments: Array<Record<string, unknown>>;
    inventory_movements: Array<Record<string, unknown>>;
    inventory: Array<Record<string, unknown>>;
  };
};
