# Laser Webpanel

激光雕刻排单服务，采用 `Next.js + Node/Hono API + PostgreSQL + 本地文件存储 + 本地同步器`。

## 目录

- `apps/web`: Next.js 前端
- `apps/worker`: Node/Hono API、PostgreSQL schema、本地上传文件服务
- `sync-agent`: 本地常驻下载器，每 60 秒轮询一次待下载订单
- `deploy`: 源站 Docker Compose 与 Nginx 入口配置

## 快速开始

1. 安装依赖
   - `pnpm install`
2. 准备 PostgreSQL，并设置 `DATABASE_URL`
3. 初始化数据库
   - `pnpm migrate:api`
4. 启动 API
   - `pnpm dev:api`
5. 启动前端
   - `pnpm dev:web`
6. 启动本地同步器
   - `pnpm sync:agent`

建议给同步器单独配置 `SYNC_SHARED_TOKEN`，避免直接复用后台登录 token。

## 部署

- 推荐使用 `deploy/docker-compose.yml` 部署到源站服务器。

详细配置见 [docs/deployment.md](/Users/andyzhao/Documents/claude%20code/laser_webpanel/docs/deployment.md).
