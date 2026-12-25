import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
