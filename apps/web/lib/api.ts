export type OrderStatus =
  | "queued"
  | "downloaded"
  | "processing"
  | "ready_for_pickup"
  | "completed"
  | "cancelled";

export interface PublicOrder {
  id: string;
  queueNo: number;
  nickname: string;
  status: OrderStatus;
  createdAt: string;
}

export interface PublicQueueResponse {
  orders: PublicOrder[];
  maxPendingOrders: number;
  unfinishedCount: number;
}

export interface OrderDetail extends PublicOrder {
  downloadUrl?: string | null;
  storageKey?: string | null;
  originalFilename?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
  updatedAt: string;
  finishedAt?: string | null;
}

export interface OrdersResponse {
  orders: OrderDetail[];
  maxPendingOrders: number;
}

export interface ApiErrorPayload {
  error: string;
}

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ??
  "https://api.neuq-ani.me";

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as ApiErrorPayload | null;
    throw new Error(payload?.error ?? `Request failed with ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function getPublicQueue(): Promise<PublicQueueResponse> {
  const response = await fetch(`${API_BASE_URL}/api/orders/public`, {
    next: { revalidate: 15 },
  });

  return parseResponse<PublicQueueResponse>(response);
}

export async function getAdminOrders(token: string): Promise<OrdersResponse> {
  const response = await fetch(`${API_BASE_URL}/api/admin/orders`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });

  return parseResponse<OrdersResponse>(response);
}
