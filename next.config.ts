import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Commit this build came from: Vercel Git integration, or --build-env APP_COMMIT_SHA for CLI deploys.
  env: { APP_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA || process.env.APP_COMMIT_SHA || "" },
  cacheComponents: true,
  partialPrefetching: true,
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
