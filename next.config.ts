import type { NextConfig } from "next";

// For GitHub Pages project sites, set NEXT_PUBLIC_BASE_PATH=/REPOSITORY_NAME.
// For username.github.io user sites or local development, leave it empty.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  images: { unoptimized: true }
};

export default nextConfig;
