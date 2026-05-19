import Link from "next/link";

import { OrderForm } from "@/components/order-form";
import { getPublicQueue } from "@/lib/api";

export const revalidate = 15;
export const dynamic = "force-dynamic";

const statusLabel: Record<string, string> = {
  queued: "待下载",
  downloaded: "已下载",
  processing: "处理中",
  ready_for_pickup: "可取件",
  completed: "已完成",
  cancelled: "已取消",
};

export default async function HomePage() {
  const queue = await getPublicQueue().catch(() => ({
    orders: [],
    maxPendingOrders: 6,
    unfinishedCount: 0,
  }));

  return (
    <main className="shell shell-home">
      <section className="compact-header">
        <div>
          <h1 className="page-title">激光雕刻排单</h1>
          <p className="page-subtitle">提交图片，查看当前队列，后台负责状态推进。</p>
        </div>
        <Link className="secondary" href="/admin">
          进入后台
        </Link>
      </section>

      <section className="stats-strip">
        <div className="stat-chip">
          <span>未完成</span>
          <strong>{queue.unfinishedCount}</strong>
        </div>
        <div className="stat-chip">
          <span>上限</span>
          <strong>{queue.maxPendingOrders}</strong>
        </div>
        <div className="stat-chip">
          <span>剩余可接</span>
          <strong>{Math.max(queue.maxPendingOrders - queue.unfinishedCount, 0)}</strong>
        </div>
        <div className="stat-chip stat-chip-wide">
          <span>支持格式</span>
          <strong>PNG / JPG / WEBP / GIF</strong>
        </div>
      </section>

      <section className="workspace-grid" id="submit">
        <section className="section panel-form">
          <div className="section-head">
            <div>
              <h2>提交工单</h2>
            </div>
            <p className="muted">填写昵称并上传图片后返回订单号和排队序号。</p>
          </div>
          <OrderForm
            maxPendingOrders={queue.maxPendingOrders}
            unfinishedCount={queue.unfinishedCount}
          />
        </section>

        <section className="section section-queue">
          <div className="section-head">
            <div>
              <h2>公开队列</h2>
            </div>
            <p className="muted">仅显示未完成订单。</p>
          </div>
          <div className="queue-list">
            {queue.orders.length === 0 ? (
              <div className="empty-state">
                <strong>当前没有排队中的公开订单</strong>
                <p className="muted">新的加工请求提交后，会按顺序显示在这里。</p>
              </div>
            ) : (
              queue.orders.map((order) => (
                <article className="queue-item" key={order.id}>
                  <div className="queue-item-top">
                    <div>
                      <p className="queue-number">QUEUE #{order.queueNo}</p>
                      <strong className="queue-name">{order.nickname}</strong>
                    </div>
                    <span className={`pill ${order.status}`}>
                      {statusLabel[order.status] ?? order.status}
                    </span>
                  </div>
                  <p className="queue-meta">{new Date(order.createdAt).toLocaleString("zh-CN")}</p>
                </article>
              ))
            )}
          </div>
        </section>
      </section>
      <footer className="site-footer">
        <span>Produced by 旖旎若鸿</span>
        <span>网络加速由 旖旎若鸿 提供</span>
      </footer>
    </main>
  );
}
