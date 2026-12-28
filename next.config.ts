import type { NextConfig } from "next";

const backendUrl = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  // Django routes own their trailing slash behavior; avoid a redirect loop at the proxy.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backendUrl}/api/:path*` },
      { source: "/accounts/:path*", destination: `${backendUrl}/accounts/:path*` },
      { source: "/static/:path*", destination: `${backendUrl}/static/:path*` }
    ];
  }
};

export default nextConfig;
