-- Parking UTP - PostgreSQL
-- Ejecutar este archivo manualmente en Railway -> PostgreSQL -> Query.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS parking_zones (
  id CHAR(1) PRIMARY KEY CHECK (id IN ('A','B','C')),
  name VARCHAR(80) NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0)
);

INSERT INTO parking_zones (id, name, capacity) VALUES
  ('A', 'Docentes', 8),
  ('B', 'Estudiantes y docentes', 8),
  ('C', 'Estudiantes y visitas', 8)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, capacity = EXCLUDED.capacity;

CREATE TABLE IF NOT EXISTS parking_config (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  auto_hourly_rate NUMERIC(10,2) NOT NULL DEFAULT 3.00 CHECK (auto_hourly_rate >= 0),
  moto_hourly_rate NUMERIC(10,2) NOT NULL DEFAULT 1.50 CHECK (moto_hourly_rate >= 0),
  occupancy_alert_threshold INTEGER NOT NULL DEFAULT 75 CHECK (occupancy_alert_threshold BETWEEN 1 AND 99),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO parking_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS parking_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plate VARCHAR(16) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('estudiante','docente','visita')),
  vehicle_type VARCHAR(10) NOT NULL CHECK (vehicle_type IN ('auto','moto')),
  zone_id CHAR(1) NOT NULL REFERENCES parking_zones(id),
  entry_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  exit_at TIMESTAMPTZ,
  hourly_rate NUMERIC(10,2) NOT NULL CHECK (hourly_rate >= 0),
  duration_ms BIGINT,
  total_fee NUMERIC(10,2),
  status VARCHAR(12) NOT NULL DEFAULT 'EN_CURSO' CHECK (status IN ('EN_CURSO','FINALIZADO')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (status = 'EN_CURSO' AND exit_at IS NULL AND duration_ms IS NULL AND total_fee IS NULL)
    OR
    (status = 'FINALIZADO' AND exit_at IS NOT NULL AND duration_ms IS NOT NULL AND total_fee IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_vehicle_plate
  ON parking_records (plate) WHERE status = 'EN_CURSO';
CREATE INDEX IF NOT EXISTS idx_parking_records_entry ON parking_records(entry_at DESC);
CREATE INDEX IF NOT EXISTS idx_parking_records_zone_status ON parking_records(zone_id, status);

CREATE TABLE IF NOT EXISTS parking_zone_changes (
  id BIGSERIAL PRIMARY KEY,
  record_id UUID NOT NULL REFERENCES parking_records(id) ON DELETE CASCADE,
  from_zone CHAR(1) NOT NULL REFERENCES parking_zones(id),
  to_zone CHAR(1) NOT NULL REFERENCES parking_zones(id),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NOT NULL,
  responsible VARCHAR(120) NOT NULL
);

CREATE TABLE IF NOT EXISTS parking_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  type VARCHAR(40) NOT NULL CHECK (type IN ('Error de registro','Ingreso duplicado','Diferencia de conteo','Corrección de zona','Sin cupo','Otro')),
  description TEXT NOT NULL,
  responsible VARCHAR(120) NOT NULL DEFAULT '',
  status VARCHAR(10) NOT NULL DEFAULT 'ABIERTA' CHECK (status IN ('ABIERTA','RESUELTA')),
  resolved_at TIMESTAMPTZ
);

-- No se almacenan datos de tarjetas ni pagos en línea en este prototipo.
