FROM node:22-alpine

WORKDIR /app
RUN corepack enable

ARG NEXT_PUBLIC_API_BASE_URL=https://api.neuq-ani.me
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --filter web --frozen-lockfile

COPY apps/web apps/web

WORKDIR /app/apps/web
RUN pnpm build

EXPOSE 3000
CMD ["pnpm", "start"]
