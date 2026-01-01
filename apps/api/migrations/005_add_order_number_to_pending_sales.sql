-- Migration: Add order_number and indexes to pending_sales
-- Run this in your Neon PostgreSQL console

ALTER TABLE pending_sales
  ADD COLUMN IF NOT EXISTS order_number TEXT;

UPDATE pending_sales
SET order_number = COALESCE(order_number, 'CLW' || RIGHT(EXTRACT(EPOCH FROM created_at)::bigint::text, 8))
WHERE order_number IS NULL;

ALTER TABLE pending_sales
  ALTER COLUMN order_number SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'pending_sales_order_number_unique'
  ) THEN
    ALTER TABLE pending_sales
      ADD CONSTRAINT pending_sales_order_number_unique UNIQUE (order_number);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_pending_sales_status_pending
  ON pending_sales(status) WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_pending_sales_order_number
  ON pending_sales(order_number);

