import type { NextConfig } from "next";

// STATIC_EXPORT=1 builds a static preview (no server: payments, Bambu and
// scan-processing API routes are excluded by scripts/build-preview.sh).
const isExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(isExport
    ? { output: "export", trailingSlash: false, images: { unoptimized: true }, assetPrefix: process.env.ASSET_PREFIX || undefined }
    : { cacheComponents: true, partialPrefetching: true }),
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
