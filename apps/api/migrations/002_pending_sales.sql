-- Migration: Create pending_sales table for orders awaiting human approval
-- Run this in your Neon PostgreSQL console

CREATE TABLE IF NOT EXISTS pending_sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  branch_id UUID NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_name TEXT,
  items JSONB NOT NULL, -- [{variant_id, qty, price, name}]
  subtotal NUMERIC(12,2),
  shipping_cost NUMERIC(12,2),
  shipping_address TEXT,
  shipping_coords JSONB, -- {lat, lon}
  total NUMERIC(12,2),
  payment_method TEXT, -- 'efectivo', 'transferencia'
  status TEXT DEFAULT 'pending', -- 'pending', 'confirmed', 'cancelled'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ,
  confirmed_by UUID, -- ID del admin que confirmó
  notes TEXT
);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_pending_sales_status ON pending_sales(status);
CREATE INDEX IF NOT EXISTS idx_pending_sales_created ON pending_sales(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pending_sales_tenant ON pending_sales(tenant_id, status);
