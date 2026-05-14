FROM node:22-slim AS base
RUN npm install -g pnpm

WORKDIR /app

# Copy workspace manifests
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/cover-sidecar/package.json ./apps/cover-sidecar/

RUN pnpm install --frozen-lockfile

# Copy source
COPY packages/shared ./packages/shared
COPY apps/cover-sidecar ./apps/cover-sidecar
COPY tsconfig.base.json ./

# Build
WORKDIR /app/apps/cover-sidecar
RUN pnpm build

EXPOSE 3001
CMD ["node", "dist/index.js"]
