import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { Env } from "./types";

interface UploadedFileResult {
  storageKey: string;
  downloadUrl: string;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/$/, "");
}

function safeExtension(filename: string): string {
  if (!filename.includes(".") || filename.lastIndexOf(".") === filename.length - 1) {
    return "";
  }
  return filename.slice(filename.lastIndexOf(".")).toLowerCase().replace(/[^.\w-]/g, "");
}

function createObjectKey(file: File): string {
  const day = new Date().toISOString().slice(0, 10);
  return `orders/${day}/${crypto.randomUUID()}${safeExtension(file.name)}`;
}

export function resolveStoragePath(env: Env, storageKey: string): string {
  const normalized = path.posix.normalize(storageKey).replace(/^(\.\.\/)+/, "");
  if (normalized.startsWith("../") || path.isAbsolute(normalized)) {
    throw new Error("Invalid storage key.");
  }
  return path.join(env.UPLOAD_ROOT, normalized);
}

export async function uploadFile(env: Env, file: File): Promise<UploadedFileResult> {
  const storageKey = createObjectKey(file);
  const target = resolveStoragePath(env, storageKey);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, Buffer.from(await file.arrayBuffer()));

  return {
    storageKey,
    downloadUrl: `${normalizeBaseUrl(env.PUBLIC_API_BASE_URL)}/api/files/${storageKey
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/")}`,
  };
}
