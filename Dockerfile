# syntax=docker/dockerfile:1

# ---- deps: install node_modules (incl. native better-sqlite3) --------------
FROM node:22-bookworm-slim AS deps
WORKDIR /app
# Build toolchain in case better-sqlite3 has no prebuilt binary for this platform.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

# ---- builder: compile the Next.js standalone server ------------------------
FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Bound the build's heap so a runaway compile can't consume all host RAM.
ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS=--max-old-space-size=8192
RUN npm run build

# ---- runner: minimal runtime image ----------------------------------------
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    # Databases are NOT baked into the image — they are mounted read-only here.
    MCRDB_DATA_DIR=/data

# MMseqs2 (avx2 static build) powers the in-app protein sequence-search box.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates \
 && curl -sSL https://mmseqs.com/latest/mmseqs-linux-avx2.tar.gz | tar -xz -C /opt \
 && ln -s /opt/mmseqs/bin/mmseqs /usr/local/bin/mmseqs \
 && apt-get purge -y curl && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*

# Run as the unprivileged `node` user that the base image already provides.
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public

USER node
EXPOSE 3000
# Standalone output entrypoint.
CMD ["node", "server.js"]
