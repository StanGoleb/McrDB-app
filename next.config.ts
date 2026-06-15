import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Emit a self-contained server bundle in `.next/standalone` so the Docker
  // image can run `node server.js` without shipping the full node_modules tree.
  output: "standalone",

  // better-sqlite3 is a native module — keep it external to the server bundle
  // so its prebuilt .node binary is loaded from node_modules at runtime.
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
