# Deployment

## Source Server

The production deployment is self-hosted on the neuq-ani.me origin server.

- `apps/web`: Next.js frontend for `laser.neuq-ani.me`
- `apps/worker`: Node/Hono API for `api.neuq-ani.me`
- `postgres`: PostgreSQL 16 for orders and settings
- `sync-agent`: persistent downloader pointed at `https://api.neuq-ani.me`

Use `deploy/docker-compose.yml` as the canonical source-server layout.

## API Environment

Required:

- `DATABASE_URL`
- `UPLOAD_ROOT`, default `/data/laser/uploads`
- `PUBLIC_API_BASE_URL`, production `https://api.neuq-ani.me`
- `ADMIN_PASSWORD`
- `ADMIN_TOKEN_SECRET`
- `SYNC_SHARED_TOKEN`

Optional:

- `PUBLIC_QUEUE_CACHE_TTL_SECONDS`, default `20`
- `MAX_UPLOAD_BYTES`, default `10485760`
- `CORS_ORIGIN`, default `*`
- `PORT`, default `8787`

## Sync Agent

Use environment variables:

- `SYNC_API_BASE_URL=https://api.neuq-ani.me`
- `SYNC_API_TOKEN`
- `SYNC_DOWNLOAD_ROOT`
- `SYNC_POLL_INTERVAL_MS`, optional, default `60000`

`SYNC_API_TOKEN` should use `SYNC_SHARED_TOKEN`, not the admin password.
