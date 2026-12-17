import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.CAP_BUILD === "1" ? "export" : undefined,
  images: { unoptimized: true },
  trailingSlash: process.env.CAP_BUILD === "1",
  poweredByHeader: false,
};

export default nextConfig;