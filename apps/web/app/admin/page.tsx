import Link from "next/link";

import { AdminPanel } from "@/components/admin-panel";

export default function AdminPage() {
  return (
    <main className="shell shell-admin">
      <section className="compact-header">
        <div>
          <h1 className="page-title">后台控制台</h1>
          <p className="page-subtitle">登录后修改上限、查看原图链接并推进订单状态。</p>
        </div>
        <Link className="secondary" href="/">
          返回前台
        </Link>
      </section>

      <AdminPanel initialMaxPendingOrders={6} initialOrders={[]} />
    </main>
  );
}
