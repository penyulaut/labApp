CREATE TABLE IF NOT EXISTS picket_rotation_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  room_name VARCHAR(120) NOT NULL DEFAULT 'Lab Komputer',
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  member_order BIGINT[] NOT NULL DEFAULT '{}'::bigint[],
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO picket_rotation_config (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS picket_rotation_overrides (
  schedule_date DATE PRIMARY KEY,
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  room_name VARCHAR(120),
  reason VARCHAR(255) NOT NULL DEFAULT '',
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_picket_rotation_overrides_user
  ON picket_rotation_overrides (user_id, schedule_date);

DROP TRIGGER IF EXISTS picket_rotation_config_set_updated_at ON picket_rotation_config;
CREATE TRIGGER picket_rotation_config_set_updated_at BEFORE UPDATE ON picket_rotation_config
FOR EACH ROW EXECUTE FUNCTION public.labassist_set_updated_at();

DROP TRIGGER IF EXISTS picket_rotation_overrides_set_updated_at ON picket_rotation_overrides;
CREATE TRIGGER picket_rotation_overrides_set_updated_at BEFORE UPDATE ON picket_rotation_overrides
FOR EACH ROW EXECUTE FUNCTION public.labassist_set_updated_at();

ALTER TABLE picket_rotation_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE picket_rotation_overrides ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE picket_rotation_config, picket_rotation_overrides FROM anon, authenticated';
  END IF;
END
$$;
