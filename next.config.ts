import type { NextConfig } from "next";

// Vercel builds without a backend address would quietly point at localhost
if (process.env.VERCEL && !process.env.BACKEND_URL) {
  throw new Error("Set BACKEND_URL to the backend's address, e.g. https://api.example.com");
}
const backend = (process.env.BACKEND_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: { root: __dirname },
  // the backend decides which of its addresses end with "/"
  skipTrailingSlashRedirect: true,
  // five leave documents of 5 MB each go in one request
  experimental: { proxyClientMaxBodySize: "27mb" },
  // The browser only ever talks to this site, so the session cookie stays first-party.
  // Two rules each: ":path*" alone drops the last "/" and the backend then redirects in a loop.
  rewrites: async () =>
    ["api", "accounts"].flatMap((root) => [
      { source: `/${root}/:path*/`, destination: `${backend}/${root}/:path*/` },
      { source: `/${root}/:path*`, destination: `${backend}/${root}/:path*` },
    ]),
  // each area opens on its first page
  redirects: async () => [
    { source: "/recruitment", destination: "/recruitment/jobs", permanent: false },
    { source: "/recruitment/jobs/:jobId", destination: "/recruitment/jobs/:jobId/all", permanent: false },
    { source: "/leave", destination: "/leave/dashboard", permanent: false },
    // where these were before they moved to Config & holidays
    { source: "/leave/holidays", destination: "/leave/config", permanent: false },
    { source: "/leave/balances", destination: "/leave/config/balances", permanent: false },
    { source: "/leave/everyone", destination: "/leave/approvals", permanent: false },
    { source: "/settings", destination: "/settings/profile", permanent: false },
  ],
  headers: async () => [
    {
      // resumes under /api set their own headers, because they open inside a page
      source: "/((?!api/).*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};

export default nextConfig;
