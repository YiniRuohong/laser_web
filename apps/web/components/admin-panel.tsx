"use client";

import { FormEvent, useEffect, useState, useTransition } from "react";

import { API_BASE_URL, OrderDetail, OrderStatus } from "@/lib/api";

const nextStatuses: OrderStatus[] = [
  "queued",
  "downloaded",
  "processing",
  "ready_for_pickup",
  "completed",
  "cancelled",
];

const statusLabel: Record<OrderStatus, string> = {
  queued: "待下载",
  downloaded: "已下载",
  processing: "雕刻中",
  ready_for_pickup: "可取件",
  completed: "已完成",
  cancelled: "已取消",
};

interface AdminPanelProps {
  initialOrders: OrderDetail[];
  initialMaxPendingOrders: number;
}

export function AdminPanel({ initialOrders, initialMaxPendingOrders }: AdminPanelProps) {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [orders, setOrders] = useState(initialOrders);
  const [maxPendingOrders, setMaxPendingOrders] = useState(initialMaxPendingOrders);
  const [draftMax, setDraftMax] = useState(String(initialMaxPendingOrders));
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const stored = window.localStorage.getItem("laser-admin-token");
    if (stored) {
      setToken(stored);
      refreshOrders(stored).catch(() => {
        window.localStorage.removeItem("laser-admin-token");
        setToken("");
      });
    }
  }, []);

  async function refreshOrders(authToken: string) {
    const response = await fetch(`${API_BASE_URL}/api/admin/orders`, {
      headers: { Authorization: `Bearer ${authToken}` },
      cache: "no-store",
    });
    const payload = (await response.json()) as
      | { orders: OrderDetail[]; maxPendingOrders: number }
      | { error: string };

    if (!response.ok) {
      throw new Error("error" in payload ? payload.error : "读取后台订单失败");
    }

    if (!("orders" in payload)) {
      throw new Error("后台返回了无效的订单数据。");
    }

    setOrders(payload.orders);
    setMaxPendingOrders(payload.maxPendingOrders);
    setDraftMax(String(payload.maxPendingOrders));
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/admin/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        const payload = (await response.json()) as
          | { token: string }
          | { error: string };

        if (!response.ok || !("token" in payload)) {
          throw new Error("error" in payload ? payload.error : "登录失败");
        }

        window.localStorage.setItem("laser-admin-token", payload.token);
        setToken(payload.token);
        setPassword("");
        await refreshOrders(payload.token);
        setMessage("后台登录成功。");
      } catch (loginError) {
        setError(loginError instanceof Error ? loginError.message : "登录失败");
      }
    });
  }

  function updateStatus(orderId: string, status: OrderStatus) {
    if (!token) {
      setError("请先登录后台。");
      return;
    }

    setMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/admin/orders/${orderId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status }),
        });
        const payload = (await response.json()) as
          | { success: true }
          | { error: string };

        if (!response.ok) {
          throw new Error("error" in payload ? payload.error : "状态更新失败");
        }

        await refreshOrders(token);
        setMessage(`订单 ${orderId} 已更新为 ${statusLabel[status]}。`);
      } catch (statusError) {
        setError(statusError instanceof Error ? statusError.message : "状态更新失败");
      }
    });
  }

  function updateLimit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      setError("请先登录后台。");
      return;
    }

    setMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/admin/settings/max-pending-orders`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ maxPendingOrders: Number(draftMax) }),
        });
        const payload = (await response.json()) as
          | { maxPendingOrders: number }
          | { error: string };

        if (!response.ok || !("maxPendingOrders" in payload)) {
          throw new Error("error" in payload ? payload.error : "上限更新失败");
        }

        setMaxPendingOrders(payload.maxPendingOrders);
        setDraftMax(String(payload.maxPendingOrders));
        setMessage(`排单上限已更新为 ${payload.maxPendingOrders}。`);
      } catch (limitError) {
        setError(limitError instanceof Error ? limitError.message : "上限更新失败");
      }
    });
  }

  async function downloadOriginal(order: OrderDetail) {
    if (!token || !order.downloadUrl) {
      setError("请先登录后台。");
      return;
    }

    setMessage(null);
    setError(null);

    try {
      const response = await fetch(order.downloadUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "原图下载失败");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = order.originalFilename ?? `${order.id}.bin`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "原图下载失败");
    }
  }

  return (
    <div className="admin-grid">
      <section className="section admin-sidebar">
        <div className="section-head compact-head">
          <div>
            <span className="section-kicker">Access</span>
            <h2>后台登录</h2>
          </div>
          <span className={`pill ${token ? "ready_for_pickup" : "queued"}`}>
            {token ? "已登录" : "未登录"}
          </span>
        </div>

        <form className="form-grid" onSubmit={login}>
          <div className="field">
            <label htmlFor="admin-password">后台密码</label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <div className="button-row admin-actions-row">
            <button className="primary" disabled={isPending} type="submit">
              登录
            </button>
            {token ? (
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  window.localStorage.removeItem("laser-admin-token");
                  setToken("");
                  setMessage("已退出后台。");
                }}
              >
                退出
              </button>
            ) : null}
          </div>
        </form>

        <div className="admin-divider" />

        <form className="form-grid" onSubmit={updateLimit}>
          <div className="section-head compact-head">
            <div>
              <span className="section-kicker">Capacity</span>
              <h2>排单上限</h2>
            </div>
          </div>
          <div className="field">
            <label htmlFor="max-pending-orders">当前可接未完成订单上限</label>
            <input
              id="max-pending-orders"
              inputMode="numeric"
              min={1}
              type="number"
              value={draftMax}
              onChange={(event) => setDraftMax(event.target.value)}
            />
          </div>
          <div className="button-row admin-actions-row">
            <button className="secondary" disabled={isPending || !token} type="submit">
              更新上限
            </button>
            <span className="muted inline-note">当前值：{maxPendingOrders}</span>
          </div>
        </form>

        {message ? <p className="success terminal-line">{message}</p> : null}
        {error ? <p className="error terminal-line">{error}</p> : null}
      </section>

      <section className="section admin-main">
        <div className="section-head">
          <div>
            <span className="section-kicker">Orders</span>
            <h2>订单列表</h2>
          </div>
          <p className="muted">完成态订单仍保留在后台，但不会继续出现在公开排单页。</p>
        </div>

        <div className="orders-list">
          {orders.length === 0 ? (
            <div className="empty-state">
              <strong>还没有订单</strong>
              <p className="muted">提交新订单后会出现在这里。</p>
            </div>
          ) : (
            orders.map((order) => (
              <article className="order-item" key={order.id}>
                <div className="order-header">
                  <div>
                    <p className="queue-number">QUEUE #{order.queueNo}</p>
                    <strong className="queue-name">{order.nickname}</strong>
                    <p className="queue-meta">
                      {new Date(order.createdAt).toLocaleString("zh-CN")} · {order.originalFilename}
                    </p>
                  </div>
                  <span className={`pill ${order.status}`}>{statusLabel[order.status]}</span>
                </div>

                <div className="order-links">
                  <button
                    className="secondary"
                    disabled={!token || !order.downloadUrl}
                    type="button"
                    onClick={() => downloadOriginal(order)}
                  >
                    下载原图
                  </button>
                  <code className="code order-code">{order.id}</code>
                </div>

                <div className="status-grid admin-status-grid">
                  {nextStatuses.map((status) => (
                    <button
                      className="secondary status-button"
                      disabled={!token || isPending || status === order.status}
                      key={status}
                      type="button"
                      onClick={() => updateStatus(order.id, status)}
                    >
                      {statusLabel[status]}
                    </button>
                  ))}
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
