export type OrderStatus =
  | "queued"
  | "downloaded"
  | "processing"
  | "ready_for_pickup"
  | "completed"
  | "cancelled";

export interface Env {
  DATABASE_URL: string;
  UPLOAD_ROOT: string;
  PUBLIC_API_BASE_URL: string;
  ADMIN_PASSWORD: string;
  ADMIN_TOKEN_SECRET: string;
  SYNC_SHARED_TOKEN?: string;
  PUBLIC_QUEUE_CACHE_TTL_SECONDS?: string;
  MAX_UPLOAD_BYTES?: string;
  CORS_ORIGIN?: string;
  PORT?: string;
}

export interface OrderRow {
  id: string;
  queue_no: number;
  nickname: string;
  status: OrderStatus;
  storage_key: string | null;
  download_url: string | null;
  original_filename: string | null;
  mime_type: string | null;
  file_size: number | null;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
}

export interface PublicOrder {
  id: string;
  queueNo: number;
  nickname: string;
  status: OrderStatus;
  createdAt: string;
}

export interface OrderDetail extends PublicOrder {
  updatedAt: string;
  finishedAt: string | null;
  storageKey: string | null;
  downloadUrl: string | null;
  originalFilename: string | null;
  mimeType: string | null;
  fileSize: number | null;
}
