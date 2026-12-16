import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@sio/rechte", "@sio/cover"],
  poweredByHeader: false,
};

export default nextConfig;
