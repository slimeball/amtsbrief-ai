# syntax=docker/dockerfile:1
# Build context: repository root (needs packages/shared, pnpm-lock.yaml and samples/).
#   docker build -f apps/api/Dockerfile -t amtsbrief-api .

FROM node:22-bookworm-slim AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @amtsbrief/api...
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @amtsbrief/api build \
 && pnpm --filter @amtsbrief/api deploy --prod /out \
 && cp -r apps/api/dist apps/api/prisma /out/ \
 && cd /out && npx --yes prisma@6 generate --schema prisma/schema.prisma

FROM node:22-bookworm-slim
# poppler-utils: pdftoppm rasterises PDFs at 300 dpi for Tesseract (AC3.1).
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=4000 MOCK_FIXTURES_DIR=/app/samples
WORKDIR /app/apps/api
COPY --from=build /out ./
# Mock OCR/LLM providers read fabricated fixtures from here (no real data).
COPY samples /app/samples
USER node
EXPOSE 4000
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
