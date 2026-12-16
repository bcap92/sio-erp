import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@sio/rechte"],
  poweredByHeader: false,
};

export default nextConfig;
