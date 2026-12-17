# SIO ERP zum lokalen Testen (Docker Desktop). Nicht für den Betrieb: enthält Entwicklungswerkzeuge.
FROM node:22-bookworm-slim
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @sio/web build
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
ENTRYPOINT ["sh", "/app/docker/start.sh"]
