import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

const cwd = process.cwd();
const parentDir = path.resolve(cwd, "..");
const workspaceRoot =
  !existsSync(path.join(cwd, "node_modules", "next")) &&
  existsSync(path.join(parentDir, "node_modules", "next"))
    ? parentDir
    : cwd;

const config: NextConfig = {
  poweredByHeader: false,
  output: "standalone",
  turbopack: { root: workspaceRoot },
  outputFileTracingRoot: workspaceRoot,
  async redirects() {
    return [
      { source: "/operator/sign-in", destination: "/sign-in", permanent: true },
      { source: "/operator/investigations/:path*", destination: "/workspace/verifications/:path*", permanent: true },
      { source: "/operator/:path*", destination: "/workspace/:path*", permanent: true },
      { source: "/investigations/:path*", destination: "/examples/:path*", permanent: true },
    ];
  },
  async rewrites() {
    return [
      { source: "/api/operator/:path*", destination: "/api/workspace/:path*" },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`,
          },
        ],
      },
    ];
  },
};
export default config;
