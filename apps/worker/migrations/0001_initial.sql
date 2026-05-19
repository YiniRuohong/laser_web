CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

INSERT INTO settings (key, value, updated_at)
VALUES ('max_pending_orders', '6', NOW())
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  queue_no INTEGER NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  status TEXT NOT NULL,
  storage_key TEXT,
  download_url TEXT,
  original_filename TEXT,
  mime_type TEXT,
  file_size BIGINT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS order_status_history (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_status_created_at ON orders(status, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_queue_no ON orders(queue_no);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);
