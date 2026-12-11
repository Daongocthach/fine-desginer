# syntax=docker/dockerfile:1
# Builds the self-contained Linux native payload (Node 22 + 9Router + Python cascadio + server + web)
ARG NODE_VERSION=22.14.0
ARG NINEROUTER_VERSION=0.5.86
ARG APP_VERSION=1.0.0

FROM node:22-bookworm-slim AS builder
ARG NODE_VERSION
ARG NINEROUTER_VERSION
ARG APP_VERSION

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-venv make g++ openssl ca-certificates curl xz-utils \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@11.25.0 --activate

# 1. Build designer-web (SPA + runtime template)
WORKDIR /src/designer-web
COPY designer-web/package.json designer-web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY designer-web/ ./
ENV VITE_API_URL=/api
RUN npm run build && npm run build:runtime

# 2. Build designer-server (NestJS + Prisma + linux native modules)
WORKDIR /src/designer-server
COPY designer-server/package.json designer-server/pnpm-lock.yaml designer-server/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY designer-server/ ./
RUN pnpm prisma:generate && pnpm build

# 3. Assemble staged payload
WORKDIR /stage
RUN mkdir -p runtime server web scripts \
  && echo "${APP_VERSION}" > VERSION \
  && cp -a /src/designer-web/dist web/dist \
  && cp -a /src/designer-web/dist-runtime web/dist-runtime \
  && cp -a /src/designer-server/dist server/dist \
  && cp -a /src/designer-server/prisma server/prisma \
  && cp -a /src/designer-server/node_modules server/node_modules \
  && cp -a /src/designer-server/package.json server/package.json \
  && mkdir -p server/scripts \
  && cp -a /src/designer-server/scripts/cad-to-glb.py server/scripts/cad-to-glb.py

# 4. Bundle portable Node 22 + 9Router
RUN ARCH="$(dpkg --print-architecture)" \
  && NODE_ARCH="$([ "$ARCH" = "arm64" ] && echo "arm64" || echo "x64")" \
  && curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${NODE_ARCH}.tar.xz" -o /tmp/node.tar.xz \
  && tar -xJf /tmp/node.tar.xz -C runtime \
  && mv "runtime/node-v${NODE_VERSION}-linux-${NODE_ARCH}" runtime/node \
  && rm -f /tmp/node.tar.xz \
  && mkdir -p runtime/ai-router \
  && runtime/node/bin/npm install --prefix runtime/ai-router "9router@${NINEROUTER_VERSION}" --no-audit --no-fund

# 5. Bundle Python CAD converter venv (cascadio)
COPY designer-server/scripts/cad-converter-requirements.txt /tmp/cad-reqs.txt
RUN python3 -m venv /stage/runtime/cad-venv \
  && /stage/runtime/cad-venv/bin/pip install --no-cache-dir -r /tmp/cad-reqs.txt \
  && /stage/runtime/cad-venv/bin/python -c "import cascadio"

# 6. Copy native installer scripts
COPY deploy/native/linux/install-native.sh scripts/install-native.sh
COPY deploy/native/common/render-nginx-conf.mjs scripts/render-nginx-conf.mjs
COPY deploy/site/server/bootstrap-admin.cjs scripts/bootstrap-admin.cjs
RUN chmod +x scripts/install-native.sh

RUN tar -czf /payload.tar.gz -C /stage .
