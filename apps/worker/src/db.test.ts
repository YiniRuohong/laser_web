import { describe, expect, it } from "vitest";

import { mapOrderDetail, mapPublicOrder } from "./db";

describe("db mappers", () => {
  const row = {
    id: "order_1",
    queue_no: 1,
    nickname: "小王",
    status: "queued" as const,
    storage_key: "orders/order_1/original.png",
    download_url: "https://example.com/file.png",
    original_filename: "file.png",
    mime_type: "image/png",
    file_size: 1024,
    created_at: "2026-05-15T00:00:00.000Z",
    updated_at: "2026-05-15T00:00:00.000Z",
    finished_at: null,
  };

  it("maps public orders", () => {
    expect(mapPublicOrder(row)).toEqual({
      id: "order_1",
      queueNo: 1,
      nickname: "小王",
      status: "queued",
      createdAt: "2026-05-15T00:00:00.000Z",
    });
  });

  it("maps order details", () => {
    expect(mapOrderDetail(row)).toMatchObject({
      id: "order_1",
      queueNo: 1,
      downloadUrl: "https://example.com/file.png",
      storageKey: "orders/order_1/original.png",
      fileSize: 1024,
    });
  });
});
