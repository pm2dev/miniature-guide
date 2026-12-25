import type { NextConfig } from "next";

// The Content-Security-Policy needs a new nonce per request, so it is in src/proxy.ts.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  // Keeps invite links, which are in the address, from being sent to other sites.
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // CSV import posts up to 5,000 rows as JSON; the 1MB default is too small.
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
  // Accounts used to live under Settings.
  async redirects() {
    return [{ source: "/settings/accounts/:path*", destination: "/accounts/:path*", permanent: false }];
  },
  // Every page is per-user and reads the session cookie, so we use plain
  // dynamic rendering rather than Cache Components.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
