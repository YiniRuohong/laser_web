import type { Env } from "./types";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function loadEnv(): Env {
  return {
    DATABASE_URL: required("DATABASE_URL"),
    UPLOAD_ROOT: process.env.UPLOAD_ROOT ?? "/data/laser/uploads",
    PUBLIC_API_BASE_URL: process.env.PUBLIC_API_BASE_URL ?? "https://api.neuq-ani.me",
    ADMIN_PASSWORD: required("ADMIN_PASSWORD"),
    ADMIN_TOKEN_SECRET: required("ADMIN_TOKEN_SECRET"),
    SYNC_SHARED_TOKEN: process.env.SYNC_SHARED_TOKEN,
    PUBLIC_QUEUE_CACHE_TTL_SECONDS: process.env.PUBLIC_QUEUE_CACHE_TTL_SECONDS,
    MAX_UPLOAD_BYTES: process.env.MAX_UPLOAD_BYTES,
    CORS_ORIGIN: process.env.CORS_ORIGIN,
    PORT: process.env.PORT,
  };
}
