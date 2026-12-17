import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@sio/rechte", "@sio/cover"],
  poweredByHeader: false,
  // pdfkit liest seine Schriftdateien zur Laufzeit aus node_modules und darf nicht gebündelt werden
  serverExternalPackages: ["pdfkit"],
};

export default nextConfig;
