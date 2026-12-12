import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const sharedSrc = path.resolve(dirname, "../../packages/shared/src/index.ts");
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  poweredByHeader: false,
  // Always define the flag at build time so `process.env.NEXT_PUBLIC_API_MOCKING === "enabled"` folds to
  // a constant and the MSW mock + demo credentials are tree-shaken out unless explicitly enabled.
  env: { NEXT_PUBLIC_API_MOCKING: process.env.NEXT_PUBLIC_API_MOCKING ?? "disabled" },
  transpilePackages: ["@amtsbrief/shared"],
  webpack(config) {
    // Consume @amtsbrief/shared from source (it uses NodeNext-style ".js" imports).
    config.resolve.alias = { ...config.resolve.alias, "@amtsbrief/shared$": sharedSrc };
    config.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return config;
  },
  async headers() {
    // Static headers. The Content-Security-Policy is set per request in src/middleware.ts.
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
