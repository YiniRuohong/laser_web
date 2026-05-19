import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

import { Hono } from "hono";
import { cors } from "hono/cors";

import { createAdminToken, extractBearerToken, verifyAdminToken, verifySyncToken } from "./auth";
import {
  createOrder,
  getAdminOrders,
  getMaxPendingOrders,
  getOrderById,
  getPendingSyncOrders,
  getPublicOrders,
  getUnfinishedCount,
  updateMaxPendingOrders,
  updateOrderStatus,
} from "./db";
import { getPool } from "./pool";
import { resolveStoragePath, uploadFile } from "./storage";
import type { Env, OrderStatus } from "./types";

const allowedTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const allowedStatuses = new Set<OrderStatus>([
  "queued",
  "downloaded",
  "processing",
  "ready_for_pickup",
  "completed",
  "cancelled",
]);

function maxUploadBytes(env: Env) {
  return Number(env.MAX_UPLOAD_BYTES ?? "10485760");
}

export function createApp(env: Env) {
  const app = new Hono();
  const pool = getPool(env);

  app.use("*", async (c, next) => {
    const corsOrigin = env.CORS_ORIGIN ?? "*";
    return cors({
      origin: corsOrigin,
      allowHeaders: ["Content-Type", "Authorization"],
      allowMethods: ["GET", "POST", "PATCH", "OPTIONS"],
    })(c, next);
  });

  app.get("/health", (c) => c.json({ ok: true }));

  app.get("/api/orders/public", async (c) => {
    const [orders, maxPendingOrders, unfinishedCount] = await Promise.all([
      getPublicOrders(pool),
      getMaxPendingOrders(pool),
      getUnfinishedCount(pool),
    ]);

    c.header("Cache-Control", `public, max-age=${Number(env.PUBLIC_QUEUE_CACHE_TTL_SECONDS ?? "20")}`);
    return c.json({ orders, maxPendingOrders, unfinishedCount });
  });

  app.get("/api/orders/:id", async (c) => {
    const order = await getOrderById(pool, c.req.param("id"));
    if (!order) {
      return c.json({ error: "订单不存在。" }, 404);
    }
    return c.json(order);
  });

  app.post("/api/orders", async (c) => {
    const formData = await c.req.formData();
    const nickname = String(formData.get("nickname") ?? "").trim();
    const file = formData.get("image");

    if (nickname.length < 1 || nickname.length > 40) {
      return c.json({ error: "昵称长度必须在 1 到 40 个字符之间。" }, 400);
    }

    if (!(file instanceof File)) {
      return c.json({ error: "请上传图片文件。" }, 400);
    }

    if (!allowedTypes.has(file.type)) {
      return c.json({ error: "仅支持 PNG、JPG、WEBP、GIF 图片。" }, 400);
    }

    if (file.size > maxUploadBytes(env)) {
      return c.json({ error: "图片体积超出允许范围。" }, 400);
    }

    try {
      const orderId = crypto.randomUUID();
      const upload = await uploadFile(env, file);
      const order = await createOrder(pool, {
        orderId,
        nickname,
        originalFilename: file.name,
        mimeType: file.type,
        fileSize: file.size,
        storageKey: upload.storageKey,
        downloadUrl: upload.downloadUrl,
      });

      return c.json(order, 201);
    } catch (error) {
      return c.json(
        { error: error instanceof Error ? error.message : "订单提交失败，请稍后重试。" },
        400,
      );
    }
  });

  app.post("/api/admin/login", async (c) => {
    const payload = (await c.req.json().catch(() => null)) as { password?: string } | null;
    if (!payload?.password || payload.password !== env.ADMIN_PASSWORD) {
      return c.json({ error: "后台密码错误。" }, 401);
    }

    const token = await createAdminToken(env);
    return c.json({ token });
  });

  app.use("/api/admin/*", async (c, next) => {
    const token = extractBearerToken(c.req.raw);
    const valid = await verifyAdminToken(env, token);
    if (!valid) {
      return c.json({ error: "后台鉴权失败。" }, 401);
    }
    return next();
  });

  app.get("/api/admin/orders", async (c) => {
    const [orders, maxPendingOrders] = await Promise.all([
      getAdminOrders(pool),
      getMaxPendingOrders(pool),
    ]);
    return c.json({ orders, maxPendingOrders });
  });

  app.patch("/api/admin/orders/:id", async (c) => {
    const payload = (await c.req.json().catch(() => null)) as { status?: OrderStatus } | null;
    const status = payload?.status;
    if (!status || !allowedStatuses.has(status)) {
      return c.json({ error: "缺少目标状态。" }, 400);
    }

    try {
      return c.json(await updateOrderStatus(pool, c.req.param("id"), status));
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : "状态更新失败。" }, 400);
    }
  });

  app.patch("/api/admin/settings/max-pending-orders", async (c) => {
    const payload = (await c.req.json().catch(() => null)) as {
      maxPendingOrders?: number;
    } | null;
    const nextValue = Number(payload?.maxPendingOrders ?? 0);

    if (!Number.isInteger(nextValue) || nextValue < 1 || nextValue > 999) {
      return c.json({ error: "排单上限必须是 1 到 999 之间的整数。" }, 400);
    }

    try {
      return c.json(await updateMaxPendingOrders(pool, nextValue));
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : "上限更新失败。" }, 400);
    }
  });

  app.use("/api/sync/*", async (c, next) => {
    const token = extractBearerToken(c.req.raw);
    const valid = verifySyncToken(env, token) || (await verifyAdminToken(env, token));
    if (!valid) {
      return c.json({ error: "同步鉴权失败。" }, 401);
    }
    return next();
  });

  app.get("/api/sync/pending", async (c) => {
    const orders = await getPendingSyncOrders(pool);
    return c.json({ orders });
  });

  app.post("/api/sync/orders/:id/downloaded", async (c) => {
    try {
      return c.json(
        await updateOrderStatus(pool, c.req.param("id"), "downloaded", "Downloaded by sync agent"),
      );
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : "回写下载状态失败。" }, 400);
    }
  });

  app.get("/api/files/*", async (c) => {
    const token = extractBearerToken(c.req.raw);
    const valid = verifySyncToken(env, token) || (await verifyAdminToken(env, token));
    if (!valid) {
      return c.json({ error: "文件下载鉴权失败。" }, 401);
    }

    const storageKey = c.req.path.replace(/^\/api\/files\//, "");
    const filePath = resolveStoragePath(env, decodeURIComponent(storageKey));
    try {
      await stat(filePath);
    } catch {
      return c.json({ error: "文件不存在。" }, 404);
    }

    return new Response(Readable.toWeb(createReadStream(filePath)) as ReadableStream, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": "attachment",
      },
    });
  });

  return app;
}
