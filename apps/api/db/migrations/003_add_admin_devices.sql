CREATE TABLE IF NOT EXISTS admin_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID,
  fcm_token TEXT NOT NULL UNIQUE,
  device_name TEXT,
  platform TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_active TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_admin_devices_token ON admin_devices(fcm_token);
CREATE INDEX idx_admin_devices_active ON admin_devices(last_active DESC);

COMMENT ON TABLE admin_devices IS 'Dispositivos registrados para recibir notificaciones push';

