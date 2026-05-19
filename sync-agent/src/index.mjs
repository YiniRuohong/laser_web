import fs from "node:fs/promises";
import path from "node:path";

const API_BASE_URL = requiredEnv("SYNC_API_BASE_URL").replace(/\/$/, "");
const API_TOKEN = requiredEnv("SYNC_API_TOKEN");
const DOWNLOAD_ROOT = requiredEnv("SYNC_DOWNLOAD_ROOT");
const POLL_INTERVAL_MS = Number(process.env.SYNC_POLL_INTERVAL_MS ?? "60000");

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function sanitizeSegment(input) {
  return input.replace(/[^\p{L}\p{N}_-]+/gu, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "order";
}

async function fetchPendingOrders() {
  const response = await fetch(`${API_BASE_URL}/api/sync/pending`, {
    headers: { Authorization: `Bearer ${API_TOKEN}` },
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error ?? `Pending request failed with ${response.status}`);
  }

  return payload.orders;
}

async function markDownloaded(orderId) {
  const response = await fetch(`${API_BASE_URL}/api/sync/orders/${orderId}/downloaded`, {
    method: "POST",
    headers: { Authorization: `Bearer ${API_TOKEN}` },
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error ?? `Download callback failed with ${response.status}`);
  }
}

async function downloadFile(url, destination) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Download failed with ${response.status}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  await fs.writeFile(destination, Buffer.from(arrayBuffer));
}

async function processOrder(order) {
  const safeNickname = sanitizeSegment(order.nickname);
  const extension = order.originalFilename?.includes(".")
    ? order.originalFilename.slice(order.originalFilename.lastIndexOf("."))
    : ".bin";
  const folderName = `${String(order.queueNo).padStart(3, "0")}_${safeNickname}_${order.id}`;
  const targetDir = path.join(DOWNLOAD_ROOT, folderName);
  const targetFile = path.join(targetDir, `source${extension}`);

  await fs.mkdir(targetDir, { recursive: true });
  await downloadFile(order.downloadUrl, targetFile);
  await markDownloaded(order.id);
  console.log(`[sync-agent] downloaded order #${order.queueNo} -> ${targetDir}`);
}

async function tick() {
  const orders = await fetchPendingOrders();
  for (const order of orders) {
    await processOrder(order);
  }
}

async function main() {
  await fs.mkdir(DOWNLOAD_ROOT, { recursive: true });
  console.log(`[sync-agent] polling ${API_BASE_URL} every ${POLL_INTERVAL_MS}ms`);
  await tick();
  setInterval(() => {
    tick().catch((error) => {
      console.error("[sync-agent] tick failed", error);
    });
  }, POLL_INTERVAL_MS);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
