import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const sharedSrc = path.resolve(dirname, "../../packages/shared/src/index.ts");
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * The browser always talks to the same-origin path /api/v1 so the httpOnly
 * `ab_session` cookie stays first-party. In dev/docker the request is proxied
 * to the NestJS API when API_PROXY_TARGET is set (e.g. http://localhost:4000).
 */
const apiProxyTarget = process.env.API_PROXY_TARGET;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  poweredByHeader: false,
  transpilePackages: ["@amtsbrief/shared"],
  webpack(config) {
    // Consume @amtsbrief/shared from source (it uses NodeNext-style ".js" imports).
    config.resolve.alias = { ...config.resolve.alias, "@amtsbrief/shared$": sharedSrc };
    config.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return config;
  },
  async rewrites() {
    if (!apiProxyTarget) return [];
    return [{ source: "/api/v1/:path*", destination: `${apiProxyTarget}/api/v1/:path*` }];
  },
};

export default withNextIntl(nextConfig);
