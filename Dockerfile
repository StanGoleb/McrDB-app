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

# MMseqs2 static builds power the in-app protein sequence-search box. Both the
# avx2 and sse41 builds are installed and a wrapper picks one per the runtime
# CPU: the avx2 binary dies with SIGILL on hosts without AVX2 (e.g. QEMU VMs
# exposing only SSE4.1), which surfaced as "mmseqs createdb failed (exit null)".
# Pinned release, checksums from the GitHub release assets.
ARG MMSEQS_VERSION=20-ae60e
ARG MMSEQS_AVX2_SHA256=170e3e73e73449c43619ef9ee3de1401bc653df9ec3fe1761d00ee042846cc9d
ARG MMSEQS_SSE41_SHA256=f6ab59defde7d65ea7d55dd33aed167ada87cdae8b6b85fd4ba2dc6f00aa7775
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates \
 && base=https://github.com/soedinglab/MMseqs2/releases/download/${MMSEQS_VERSION} \
 && curl -fsSL -o /tmp/avx2.tgz $base/mmseqs-linux-avx2.tar.gz \
 && curl -fsSL -o /tmp/sse41.tgz $base/mmseqs-linux-sse41.tar.gz \
 && echo "${MMSEQS_AVX2_SHA256}  /tmp/avx2.tgz" | sha256sum -c - \
 && echo "${MMSEQS_SSE41_SHA256}  /tmp/sse41.tgz" | sha256sum -c - \
 && tar -xzf /tmp/avx2.tgz -C /opt && mv /opt/mmseqs /opt/mmseqs-avx2 \
 && tar -xzf /tmp/sse41.tgz -C /opt && mv /opt/mmseqs /opt/mmseqs-sse41 \
 && rm /tmp/avx2.tgz /tmp/sse41.tgz \
 && printf '#!/bin/sh\nif grep -qw avx2 /proc/cpuinfo; then exec /opt/mmseqs-avx2/bin/mmseqs "$@"; fi\nexec /opt/mmseqs-sse41/bin/mmseqs "$@"\n' > /usr/local/bin/mmseqs \
 && chmod +x /usr/local/bin/mmseqs \
 && apt-get purge -y curl && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*

# Run as the unprivileged `node` user that the base image already provides.
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public

USER node
EXPOSE 3000
# Standalone output entrypoint.
CMD ["node", "server.js"]
