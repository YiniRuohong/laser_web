import type pg from "pg";

import type { OrderDetail, OrderRow, OrderStatus, PublicOrder } from "./types";

const unfinishedStatuses: OrderStatus[] = ["queued", "downloaded", "processing", "ready_for_pickup"];
const terminalStatuses = new Set<OrderStatus>(["completed", "cancelled"]);

export function mapPublicOrder(row: OrderRow): PublicOrder {
  return {
    id: row.id,
    queueNo: Number(row.queue_no),
    nickname: row.nickname,
    status: row.status,
    createdAt: row.created_at,
  };
}

export function mapOrderDetail(row: OrderRow): OrderDetail {
  return {
    ...mapPublicOrder(row),
    updatedAt: row.updated_at,
    finishedAt: row.finished_at,
    storageKey: row.storage_key,
    downloadUrl: row.download_url,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    fileSize: row.file_size === null ? null : Number(row.file_size),
  };
}

export async function getPublicOrders(db: pg.Pool | pg.PoolClient): Promise<PublicOrder[]> {
  const result = await db.query<OrderRow>(
    `SELECT id, queue_no, nickname, status, created_at
     FROM orders
     WHERE status = ANY($1::text[])
     ORDER BY queue_no ASC
     LIMIT 30`,
    [unfinishedStatuses],
  );
  return result.rows.map(mapPublicOrder);
}

export async function getOrderById(
  db: pg.Pool | pg.PoolClient,
  orderId: string,
): Promise<OrderDetail | null> {
  const result = await db.query<OrderRow>(
    `SELECT id, queue_no, nickname, status, storage_key, download_url,
            original_filename, mime_type, file_size, created_at, updated_at, finished_at
     FROM orders
     WHERE id = $1`,
    [orderId],
  );
  return result.rows[0] ? mapOrderDetail(result.rows[0]) : null;
}

export async function getAdminOrders(db: pg.Pool | pg.PoolClient): Promise<OrderDetail[]> {
  const result = await db.query<OrderRow>(
    `SELECT id, queue_no, nickname, status, storage_key, download_url,
            original_filename, mime_type, file_size, created_at, updated_at, finished_at
     FROM orders
     ORDER BY queue_no DESC
     LIMIT 100`,
  );
  return result.rows.map(mapOrderDetail);
}

export async function getPendingSyncOrders(db: pg.Pool | pg.PoolClient): Promise<OrderDetail[]> {
  const result = await db.query<OrderRow>(
    `SELECT id, queue_no, nickname, status, storage_key, download_url,
            original_filename, mime_type, file_size, created_at, updated_at, finished_at
     FROM orders
     WHERE status = 'queued'
     ORDER BY queue_no ASC
     LIMIT 10`,
  );
  return result.rows.map(mapOrderDetail);
}

export async function getUnfinishedCount(db: pg.Pool | pg.PoolClient): Promise<number> {
  const result = await db.query<{ count: string }>(
    `SELECT COUNT(*) AS count
     FROM orders
     WHERE status = ANY($1::text[])`,
    [unfinishedStatuses],
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function getMaxPendingOrders(db: pg.Pool | pg.PoolClient): Promise<number> {
  const result = await db.query<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'max_pending_orders'",
  );
  return Number(result.rows[0]?.value ?? "6");
}

export async function createOrder(
  pool: pg.Pool,
  input: {
    orderId: string;
    nickname: string;
    originalFilename: string;
    mimeType: string;
    fileSize: number;
    storageKey: string;
    downloadUrl: string;
  },
): Promise<{ orderId: string; queueNo: number; status: OrderStatus }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(424242)");

    const maxPendingOrders = await getMaxPendingOrders(client);
    const unfinishedCount = await getUnfinishedCount(client);
    if (unfinishedCount >= maxPendingOrders) {
      throw new Error("当前排队数量已达到上限，请稍后再提交。");
    }

    const queueResult = await client.query<{ queue_no: number }>(
      "SELECT COALESCE(MAX(queue_no), 0) + 1 AS queue_no FROM orders",
    );
    const queueNo = Number(queueResult.rows[0]?.queue_no ?? 1);
    const now = new Date().toISOString();

    await client.query(
      `INSERT INTO orders (
        id, queue_no, nickname, status, storage_key, download_url,
        original_filename, mime_type, file_size, created_at, updated_at, finished_at
      ) VALUES ($1, $2, $3, 'queued', $4, $5, $6, $7, $8, $9, $9, NULL)`,
      [
        input.orderId,
        queueNo,
        input.nickname,
        input.storageKey,
        input.downloadUrl,
        input.originalFilename,
        input.mimeType,
        input.fileSize,
        now,
      ],
    );
    await insertHistory(client, input.orderId, "queued");
    await client.query("COMMIT");

    return { orderId: input.orderId, queueNo, status: "queued" };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function updateMaxPendingOrders(
  pool: pg.Pool,
  maxPendingOrders: number,
): Promise<{ maxPendingOrders: number }> {
  await pool.query(
    `INSERT INTO settings (key, value, updated_at)
     VALUES ('max_pending_orders', $1, $2)
     ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
    [String(maxPendingOrders), new Date().toISOString()],
  );
  return { maxPendingOrders };
}

export async function updateOrderStatus(
  pool: pg.Pool,
  orderId: string,
  status: OrderStatus,
  note: string | null = null,
): Promise<{ success: true }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const row = await client.query<{ status: OrderStatus }>(
      "SELECT status FROM orders WHERE id = $1 LIMIT 1",
      [orderId],
    );
    if (!row.rows[0]) {
      throw new Error("订单不存在。");
    }

    const now = new Date().toISOString();
    const finishedAt = terminalStatuses.has(status) ? now : null;
    await client.query(
      `UPDATE orders
       SET status = $1, updated_at = $2, finished_at = $3
       WHERE id = $4`,
      [status, now, finishedAt, orderId],
    );
    await insertHistory(client, orderId, status, note);
    await client.query("COMMIT");
    return { success: true };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function insertHistory(
  db: pg.Pool | pg.PoolClient,
  orderId: string,
  status: OrderStatus,
  note: string | null = null,
) {
  await db.query(
    `INSERT INTO order_status_history (order_id, status, note, created_at)
     VALUES ($1, $2, $3, $4)`,
    [orderId, status, note, new Date().toISOString()],
  );
}
