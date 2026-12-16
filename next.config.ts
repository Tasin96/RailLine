import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["node:sqlite"],
  turbopack: {},
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
};

export default nextConfig;
