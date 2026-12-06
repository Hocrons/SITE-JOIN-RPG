# Ordem VTT server + built client in one image (Azure Container Apps / App Service for Containers).
# Build from the vtt/ folder:  docker build -t paratus-vtt --build-arg VITE_PARATUS_ORIGINS=https://SEU-SITE.vercel.app .
FROM node:24-slim
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10 --activate
COPY . .
RUN pnpm install --frozen-lockfile --filter "@vtt/server..." --filter "@vtt/client..."
ARG VITE_PARATUS_ORIGINS=""
ENV VITE_PARATUS_ORIGINS=$VITE_PARATUS_ORIGINS
RUN pnpm --filter @vtt/client build

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    VTT_DB=/data/vtt.sqlite \
    VTT_ASSETS=/data/assets \
    VTT_CLIENT_DIR=/app/apps/client/dist
EXPOSE 8080
RUN mkdir -p /data && chown node:node /data
USER node
CMD ["pnpm", "--filter", "@vtt/server", "start"]
