import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const baseUrl = (process.env.HARNESS_BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const downloadBaseUrl = process.env.HARNESS_DOWNLOAD_BASE_URL?.replace(/\/$/, "");
const hostHeader = process.env.HARNESS_HOST_HEADER;
const adminPassword = process.env.HARNESS_ADMIN_PASSWORD ?? "admin-pass";
const syncToken = process.env.HARNESS_SYNC_TOKEN ?? "sync-pass";

function rewriteDownloadUrl(url) {
  if (!downloadBaseUrl) {
    return url;
  }
  const parsed = new URL(url);
  return `${downloadBaseUrl}${parsed.pathname}${parsed.search}`;
}

async function requestJson(url, init = {}) {
  const response = await fetch(url, withHarnessHeaders(init));
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { response, data };
}

function withHarnessHeaders(init = {}, extraHeaders = {}) {
  return {
    ...init,
    headers: {
      ...(hostHeader ? { Host: hostHeader } : {}),
      ...(init.headers ?? {}),
      ...extraHeaders,
    },
  };
}

function tinyPngBuffer() {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0Z8AAAAASUVORK5CYII=",
    "base64",
  );
}

async function createOrder(nickname) {
  const formData = new FormData();
  formData.append("nickname", nickname);
  formData.append(
    "image",
    new File([tinyPngBuffer()], `${nickname}.png`, { type: "image/png" }),
  );

  const { response, data } = await requestJson(`${baseUrl}/api/orders`, {
    method: "POST",
    body: formData,
  });

  return { response, data };
}

async function main() {
  const login = await requestJson(`${baseUrl}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: adminPassword }),
  });
  assert.equal(login.response.status, 200, `admin login failed: ${JSON.stringify(login.data)}`);
  const adminToken = login.data.token;
  assert.ok(adminToken, "missing admin token");

  const authHeaders = {
    Authorization: `Bearer ${adminToken}`,
    "Content-Type": "application/json",
  };

  const limit = await requestJson(`${baseUrl}/api/admin/settings/max-pending-orders`, {
    method: "PATCH",
    headers: authHeaders,
    body: JSON.stringify({ maxPendingOrders: 2 }),
  });
  assert.equal(limit.response.status, 200, `limit update failed: ${JSON.stringify(limit.data)}`);

  const first = await createOrder("harness-a");
  assert.equal(first.response.status, 201, `first order failed: ${JSON.stringify(first.data)}`);
  assert.equal(first.data.queueNo, 1);

  const second = await createOrder("harness-b");
  assert.equal(second.response.status, 201, `second order failed: ${JSON.stringify(second.data)}`);
  assert.equal(second.data.queueNo, 2);

  const rejected = await createOrder("harness-c");
  assert.notEqual(rejected.response.status, 201, "third order should be rejected at queue limit");

  const publicQueue = await requestJson(`${baseUrl}/api/orders/public`);
  assert.equal(publicQueue.response.status, 200);
  assert.equal(publicQueue.data.unfinishedCount, 2);
  assert.equal(publicQueue.data.maxPendingOrders, 2);

  const pending = await requestJson(`${baseUrl}/api/sync/pending`, {
    headers: { Authorization: `Bearer ${syncToken}` },
  });
  assert.equal(pending.response.status, 200, `pending fetch failed: ${JSON.stringify(pending.data)}`);
  assert.equal(pending.data.orders.length, 2);

  const firstDownloadUrl = pending.data.orders[0].downloadUrl;
  const fileResponse = await fetch(
    rewriteDownloadUrl(firstDownloadUrl),
    withHarnessHeaders({}, { Authorization: `Bearer ${syncToken}` }),
  );
  assert.equal(fileResponse.status, 200, `download url failed: ${firstDownloadUrl}`);
  const fileBuffer = Buffer.from(await fileResponse.arrayBuffer());
  assert.ok(fileBuffer.length > 0, "downloaded file should be non-empty");

  const syncMark = await requestJson(`${baseUrl}/api/sync/orders/${first.data.orderId}/downloaded`, {
    method: "POST",
    headers: { Authorization: `Bearer ${syncToken}` },
  });
  assert.equal(syncMark.response.status, 200, `download mark failed: ${JSON.stringify(syncMark.data)}`);

  for (const status of ["processing", "ready_for_pickup", "completed"]) {
    const updated = await requestJson(`${baseUrl}/api/admin/orders/${first.data.orderId}`, {
      method: "PATCH",
      headers: authHeaders,
      body: JSON.stringify({ status }),
    });
    assert.equal(updated.response.status, 200, `${status} update failed: ${JSON.stringify(updated.data)}`);
  }

  const third = await createOrder("harness-c");
  assert.equal(third.response.status, 201, `third order retry failed: ${JSON.stringify(third.data)}`);
  assert.equal(third.data.queueNo, 3);

  const detail = await requestJson(`${baseUrl}/api/orders/${third.data.orderId}`);
  assert.equal(detail.response.status, 200);
  assert.equal(detail.data.status, "queued");

  const orders = await requestJson(`${baseUrl}/api/admin/orders`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(orders.response.status, 200);
  assert.ok(Array.isArray(orders.data.orders));
  assert.ok(orders.data.orders.some((order) => order.id === third.data.orderId));

  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "laser-webpanel-agent-"));
  const targetDir = path.join(
    tmpRoot,
    `${String(third.data.queueNo).padStart(3, "0")}_harness-c_${third.data.orderId}`,
  );
  await fs.mkdir(targetDir, { recursive: true });
  const targetFile = path.join(targetDir, "source.png");
  const res = await fetch(
    rewriteDownloadUrl(detail.data.downloadUrl),
    withHarnessHeaders({}, { Authorization: `Bearer ${syncToken}` }),
  );
  assert.equal(res.status, 200, "detail download url should be reachable");
  await fs.writeFile(targetFile, Buffer.from(await res.arrayBuffer()));
  const stat = await fs.stat(targetFile);
  assert.ok(stat.size > 0, "saved harness file should be non-empty");

  console.log(
    JSON.stringify({
      ok: true,
      firstOrder: first.data.orderId,
      secondOrder: second.data.orderId,
      thirdOrder: third.data.orderId,
      savedFile: targetFile,
    }),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
