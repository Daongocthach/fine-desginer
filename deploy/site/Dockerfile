# syntax=docker/dockerfile:1
#
# FineDesign — images cho bản cài tại nhà máy (site), build từ thư mục gốc repo:
#
#   docker buildx build -f deploy/site/Dockerfile --target server    -t fine-design/server:<ver> .
#   docker buildx build -f deploy/site/Dockerfile --target web       -t fine-design/web:<ver> .
#   docker buildx build -f deploy/site/Dockerfile --target ai-router -t fine-design/ai-router:<ver> .
#
# Bình thường không gọi tay; dùng deploy/site/scripts/package.sh (build + đóng gói offline).
# Image chạy hoàn toàn không cần Internet: font, ảnh, runtime template đều nằm trong image.

ARG NODE_IMAGE=node:22-bookworm-slim
ARG NGINX_IMAGE=nginx:1.27-alpine

# ---------------------------------------------------------------------------
# Frontend: designer app (dist/) và runtime template (dist-runtime/)
# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS web-build
WORKDIR /src/designer-web
COPY designer-web/package.json designer-web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY designer-web/ ./
# API luôn cùng origin với web (nginx proxy /api) nên dùng đường dẫn tương đối.
ENV VITE_API_URL=/api
RUN npm run build && npm run build:runtime

# ---------------------------------------------------------------------------
# Backend: NestJS + Prisma
# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS server-build
# bcrypt cần trình biên dịch khi không có bản prebuilt; Prisma cần openssl.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-venv make g++ openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
# Bộ chuyển đổi CAD native (OpenCASCADE qua cascadio) cho file STEP/IGES quá lớn với
# bộ chuyển đổi WebAssembly (giới hạn 2GB RAM). Cài sẵn wheel lúc build để site chạy offline.
COPY designer-server/scripts/cad-converter-requirements.txt /tmp/cad-converter-requirements.txt
RUN python3 -m venv /opt/cad-converter \
  && /opt/cad-converter/bin/pip install --no-cache-dir -r /tmp/cad-converter-requirements.txt \
  && /opt/cad-converter/bin/python -c "import cascadio"
RUN corepack enable && corepack prepare pnpm@11.25.0 --activate
WORKDIR /src/designer-server
COPY designer-server/package.json designer-server/pnpm-lock.yaml designer-server/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY designer-server/ ./
RUN pnpm prisma:generate && pnpm build

# ---------------------------------------------------------------------------
# Image server: chạy migration rồi start API
# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS server
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates tini curl python3 \
  && rm -rf /var/lib/apt/lists/*
# CHECKPOINT_DISABLE: Prisma CLI không gọi ra Internet kiểm tra phiên bản (site offline).
ENV NODE_ENV=production \
    PORT=3000 \
    CHECKPOINT_DISABLE=1 \
    PRISMA_HIDE_UPDATE_MESSAGE=1 \
    CAD_CONVERTER_PYTHON=/opt/cad-converter/bin/python
WORKDIR /app/designer-server
# Giữ node_modules đầy đủ: Prisma CLI (devDependency) cần cho `migrate deploy` lúc khởi động.
COPY --from=server-build --chown=node:node /src/designer-server/node_modules ./node_modules
COPY --from=server-build --chown=node:node /src/designer-server/dist ./dist
COPY --from=server-build --chown=node:node /src/designer-server/prisma ./prisma
COPY --from=server-build --chown=node:node /src/designer-server/package.json ./package.json
# Venv dùng python3 của image (cùng bản Debian với stage build).
COPY --from=server-build /opt/cad-converter /opt/cad-converter
COPY --from=server-build --chown=node:node /src/designer-server/scripts/cad-to-glb.py ./scripts/cad-to-glb.py
COPY --chown=node:node deploy/site/server/ ./site/
# Mặc định RUNTIME_TEMPLATE_DIR=../designer-web/dist-runtime → /app/designer-web/dist-runtime
COPY --from=web-build --chown=node:node /src/designer-web/dist-runtime /app/designer-web/dist-runtime
# Site bundle cho updater online
COPY --chown=node:node deploy/site/docker-compose.yml deploy/site/.env.example /app/site-bundle/
COPY --chown=node:node deploy/site/scripts/ /app/site-bundle/scripts/
COPY --chown=node:node deploy/site/windows/ /app/site-bundle/windows/
COPY --chown=node:node docs/site-deployment.md /app/site-bundle/docs/site-deployment.md
RUN rm -f /app/site-bundle/scripts/package.sh \
          /app/site-bundle/scripts/export-dev-data.sh \
          /app/site-bundle/scripts/publish.sh \
  && chmod +x /app/site-bundle/scripts/*.sh
RUN chmod +x ./site/entrypoint.sh \
  && mkdir -p uploads storage/releases storage/work /home/node/.config \
  && chown -R node:node uploads storage /home/node/.config /app/site-bundle
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=90s --retries=5 \
  CMD curl -fsS http://127.0.0.1:3000/api/health/ready || exit 1
ENTRYPOINT ["/usr/bin/tini", "--", "./site/entrypoint.sh"]
CMD ["node", "dist/main.js"]

# ---------------------------------------------------------------------------
# Image web: nginx phục vụ SPA (HTTP hoặc HTTPS nội bộ theo FINE_TLS) và proxy về server
# ---------------------------------------------------------------------------
FROM ${NGINX_IMAGE} AS web
RUN rm -f /etc/nginx/conf.d/default.conf
# 25-fine-design.sh sinh conf.d/fine-design.conf theo FINE_TLS (HTTP thuần hoặc HTTPS) lúc khởi động.
COPY deploy/site/nginx/fine-app.conf /etc/nginx/fine-app.conf
COPY deploy/site/nginx/25-fine-design.sh /docker-entrypoint.d/25-fine-design.sh
COPY deploy/site/nginx/30-fine-runtime-ports.sh /docker-entrypoint.d/30-fine-runtime-ports.sh
RUN chmod +x /docker-entrypoint.d/25-fine-design.sh /docker-entrypoint.d/30-fine-runtime-ports.sh
COPY --from=web-build /src/designer-web/dist /usr/share/nginx/html
EXPOSE 80 443
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD wget -q --spider http://127.0.0.1/nginx-health || exit 1

# ---------------------------------------------------------------------------
# Image ai-router: 9router AI gateway
# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS ai-router
ARG NINEROUTER_VERSION=0.5.86
RUN npm install -g 9router@${NINEROUTER_VERSION} --no-audit --no-fund && npm cache clean --force \
  && mkdir -p /home/node/.9router && chown -R node:node /home/node/.9router
USER node
ENV HOME=/home/node
EXPOSE 20128
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:20128/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["9router", "-n", "--skip-update", "-p", "20128", "-H", "0.0.0.0", "-l"]

