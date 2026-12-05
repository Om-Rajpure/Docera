import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@docera/design-tokens", "@docera/shared-types"],
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/t/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
