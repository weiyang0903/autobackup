import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Runtime credentials, metadata and backups are supplied by the host.
  outputFileTracingExcludes: { "/*": ["./data/**", "./backups/**", "./.env"] },
  serverExternalPackages: ["mysql2", "node-cron", "archiver"],
  reactStrictMode: true,
  allowedDevOrigins: ["10.88.1.*"],
};

export default nextConfig;
