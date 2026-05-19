import type { Env } from "./types";

const encoder = new TextEncoder();

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(normalized + padding);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return base64Url(new Uint8Array(signature));
}

export async function createAdminToken(env: Env): Promise<string> {
  const payload = JSON.stringify({
    scope: "admin",
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  });
  const payloadEncoded = base64Url(encoder.encode(payload));
  const signature = await hmac(env.ADMIN_TOKEN_SECRET, payloadEncoded);
  return `${payloadEncoded}.${signature}`;
}

export async function verifyAdminToken(env: Env, token: string | null): Promise<boolean> {
  if (!token) {
    return false;
  }

  const [payloadEncoded, signature] = token.split(".");
  if (!payloadEncoded || !signature) {
    return false;
  }

  const expected = await hmac(env.ADMIN_TOKEN_SECRET, payloadEncoded);
  if (expected !== signature) {
    return false;
  }

  try {
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(payloadEncoded))) as {
      scope: string;
      exp: number;
    };
    return payload.scope === "admin" && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) {
    return null;
  }
  return header.slice("Bearer ".length).trim();
}

export function verifySyncToken(env: Env, token: string | null): boolean {
  return Boolean(token && env.SYNC_SHARED_TOKEN && token === env.SYNC_SHARED_TOKEN);
}
