import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
