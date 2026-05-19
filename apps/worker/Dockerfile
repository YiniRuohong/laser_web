FROM node:22-alpine

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/worker/package.json apps/worker/package.json
RUN pnpm install --filter api --frozen-lockfile

COPY apps/worker apps/worker

WORKDIR /app/apps/worker
CMD ["pnpm", "start"]
