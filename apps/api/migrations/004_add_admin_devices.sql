-- Migration: Add admin_devices table for FCM push notification tokens
-- Run this in your Neon PostgreSQL console

CREATE TABLE IF NOT EXISTS admin_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID,
  fcm_token TEXT NOT NULL UNIQUE,
  device_name TEXT,
  platform TEXT DEFAULT 'desktop',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_active TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_admin_devices_token ON admin_devices(fcm_token);
CREATE INDEX IF NOT EXISTS idx_admin_devices_active ON admin_devices(last_active DESC);
CREATE INDEX IF NOT EXISTS idx_admin_devices_admin ON admin_devices(admin_id) WHERE admin_id IS NOT NULL;

COMMENT ON TABLE admin_devices IS 'Dispositivos registrados para recibir notificaciones push via FCM';
COMMENT ON COLUMN admin_devices.fcm_token IS 'Token FCM único del dispositivo';
COMMENT ON COLUMN admin_devices.platform IS 'Plataforma: desktop, web, mobile';
