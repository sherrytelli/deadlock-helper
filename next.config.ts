import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Frontend-only app: emit a fully static site with `next build` to `out/`.
  output: "export",
  images: {
    unoptimized: true,
  },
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
