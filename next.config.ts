import type { NextConfig } from "next";

// Security headers travel with the app, so they hold on any host, not only
// behind the cluster's Traefik. The CSP allows the own origin plus the OSM map
// tiles (app/components/Map.tsx); inline scripts are needed by the Next.js
// bootstrap, which runs without a nonce. No upgrade-insecure-requests: the LAN
// copy is served over plain http.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Emit a self-contained server bundle in `.next/standalone` so the Docker
  // image can run `node server.js` without shipping the full node_modules tree.
  output: "standalone",

  // better-sqlite3 is a native module — keep it external to the server bundle
  // so its prebuilt .node binary is loaded from node_modules at runtime.
  serverExternalPackages: ["better-sqlite3"],

  poweredByHeader: false,

  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // Static reference data (country outlines for the map) only changes with
      // a deploy; let browsers keep it for a day instead of re-downloading it
      // on every visit (Next serves public/ with max-age=0 by default).
      {
        source: "/data/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
