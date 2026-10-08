-- Demo data for the DATA_TABLE widget (local/test only).
--
-- Run on a separate, empty database, never on the FINE Designer database:
--   createdb fine_demo_plant
--   psql -d fine_demo_plant -f database/seeds/data-table-demo.sql
--
-- Creates schema `plant` with sample tables, a view whose values change every
-- second (to watch the widget's auto refresh) and a read-only login
-- `fine_reader` / `fine_reader` to use in the project's database connection.
-- Re-running the script resets the demo tables.

BEGIN;

DROP SCHEMA IF EXISTS plant CASCADE;
CREATE SCHEMA plant;

CREATE TABLE plant.machines (
  id          integer PRIMARY KEY,
  code        varchar(20) NOT NULL UNIQUE,
  name        varchar(100) NOT NULL,
  line        varchar(20) NOT NULL,
  status      varchar(20) NOT NULL,
  temperature numeric(5, 1) NOT NULL,
  speed_rpm   integer NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

INSERT INTO plant.machines (id, code, name, line, status, temperature, speed_rpm, updated_at) VALUES
  (1, 'M-101', 'Máy ép A1', 'Line A', 'RUNNING', 68.4, 1450, now() - interval '2 minutes'),
  (2, 'M-102', 'Máy ép A2', 'Line A', 'RUNNING', 71.2, 1420, now() - interval '1 minute'),
  (3, 'M-103', 'Băng tải A', 'Line A', 'IDLE', 35.0, 0, now() - interval '15 minutes'),
  (4, 'M-201', 'Lò nung B1', 'Line B', 'RUNNING', 812.5, 60, now() - interval '30 seconds'),
  (5, 'M-202', 'Lò nung B2', 'Line B', 'ALARM', 905.3, 55, now() - interval '10 seconds'),
  (6, 'M-203', 'Robot gắp B', 'Line B', 'RUNNING', 42.1, 900, now() - interval '3 minutes'),
  (7, 'M-301', 'Máy đóng gói C1', 'Line C', 'STOPPED', 28.7, 0, now() - interval '1 hour'),
  (8, 'M-302', 'Máy dán nhãn C2', 'Line C', 'RUNNING', 39.9, 600, now() - interval '5 minutes');

CREATE TABLE plant.production_batches (
  id           integer PRIMARY KEY,
  batch_code   varchar(30) NOT NULL UNIQUE,
  product      varchar(100) NOT NULL,
  line         varchar(20) NOT NULL,
  quantity     integer NOT NULL,
  rejected     integer NOT NULL,
  started_at   timestamptz NOT NULL,
  finished_at  timestamptz,
  operator     varchar(100) NOT NULL
);

-- 240 batches over the last 10 days (enough to test paging, search and the row cap).
INSERT INTO plant.production_batches (id, batch_code, product, line, quantity, rejected, started_at, finished_at, operator)
SELECT
  g,
  'B' || to_char(now() - (g || ' hours')::interval, 'YYMMDD') || '-' || lpad(g::text, 4, '0'),
  (ARRAY['Chai PET 500ml', 'Nắp nhựa 28mm', 'Thùng carton 24', 'Nhãn decal', 'Phôi nhôm 6061'])[1 + g % 5],
  (ARRAY['Line A', 'Line B', 'Line C'])[1 + g % 3],
  800 + (g * 37) % 700,
  (g * 13) % 25,
  now() - (g || ' hours')::interval,
  CASE WHEN g % 11 = 0 THEN NULL ELSE now() - (g || ' hours')::interval + interval '50 minutes' END,
  (ARRAY['Nguyễn Văn An', 'Trần Thị Bình', 'Lê Hoàng Cường', 'Phạm Minh Dũng'])[1 + g % 4]
FROM generate_series(1, 240) AS g;

CREATE TABLE plant.alarm_events (
  id          bigint PRIMARY KEY,
  machine_id  integer NOT NULL REFERENCES plant.machines (id),
  severity    varchar(10) NOT NULL,
  message     text NOT NULL,
  raised_at   timestamptz NOT NULL,
  acknowledged boolean NOT NULL
);

INSERT INTO plant.alarm_events (id, machine_id, severity, message, raised_at, acknowledged)
SELECT
  g,
  1 + g % 8,
  (ARRAY['LOW', 'MEDIUM', 'HIGH'])[1 + g % 3],
  (ARRAY['Nhiệt độ vượt ngưỡng', 'Mất tín hiệu cảm biến', 'Áp suất thấp', 'Dừng khẩn cấp', 'Quá tải động cơ'])[1 + g % 5],
  now() - (g * 7 || ' minutes')::interval,
  g % 4 <> 0
FROM generate_series(1, 120) AS g;

-- Values computed from the current time: every query returns new numbers, so
-- the widget's refresh interval is visible without writing anything.
CREATE VIEW plant.live_sensors AS
SELECT
  m.code,
  m.name,
  round((m.temperature + 3 * sin(extract(epoch FROM now()) / 7 + m.id))::numeric, 1) AS temperature,
  round((50 + 20 * cos(extract(epoch FROM now()) / 5 + m.id))::numeric, 1) AS pressure_bar,
  now() AS read_at
FROM plant.machines AS m;

COMMIT;

-- Read-only login used by the FINE Designer connection (local demo password).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fine_reader') THEN
    CREATE ROLE fine_reader LOGIN PASSWORD 'fine_reader';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE fine_demo_plant TO fine_reader;
GRANT USAGE ON SCHEMA plant TO fine_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA plant TO fine_reader;
ALTER ROLE fine_reader SET search_path = plant, public;
