import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.CODEX_PREVIEW_HOST ? { allowedDevOrigins: [process.env.CODEX_PREVIEW_HOST] } : {}),
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
  },
};

export default nextConfig;
