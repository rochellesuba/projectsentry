# syntax=docker/dockerfile:1
# SentryPulse — build from source. Multi-stage: build the Next.js standalone,
# then serve it from a slim runner. Used by Render / Koyeb / Fly.io when
# deploying from this GitHub repo.
#
# Build memory: Next 16 builds are RAM-heavy. NODE_OPTIONS=--max-old-space-size=1536
# works on Fly.io's remote builder (~2GB) and Koyeb/Render build VMs with swap.
# If the build OOMs on a 512MB host, drop it to 1024 or build locally and push
# the image to a registry instead.
FROM node:20-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY prisma ./prisma
RUN npx prisma generate || true
COPY . .
ENV NODE_ENV=production
ENV NODE_OPTIONS=--max-old-space-size=1536
RUN npm run build

# Runner — serve the pre-built standalone (no node_modules in the image;
# the standalone traces only the deps it needs).
FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    HOST=0.0.0.0 \
    PORT=3000 \
    NODE_OPTIONS=--max-old-space-size=512 \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=builder /app/.next/standalone ./
EXPOSE 3000
CMD ["node", "server.js"]
