CREATE TABLE IF NOT EXISTS pending_sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  branch_id UUID NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_name TEXT,
  items JSONB NOT NULL,
  subtotal NUMERIC(12,2) NOT NULL,
  shipping_cost NUMERIC(12,2) DEFAULT 0,
  shipping_address TEXT,
  shipping_coords JSONB,
  total NUMERIC(12,2) NOT NULL,
  payment_method TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  order_number TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ,
  confirmed_by UUID,
  notes TEXT
);

CREATE INDEX idx_pending_sales_status ON pending_sales(status) WHERE status = 'pending';
CREATE INDEX idx_pending_sales_phone ON pending_sales(customer_phone);
CREATE INDEX idx_pending_sales_created ON pending_sales(created_at DESC);
CREATE INDEX idx_pending_sales_order_number ON pending_sales(order_number);

COMMENT ON TABLE pending_sales IS 'Ventas pendientes de aprobación humana (bot crea, admin confirma)';

