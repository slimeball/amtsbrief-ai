import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { buildCsp, resolveS3Origin } from "./lib/csp";
import { routing } from "./i18n/routing";

const intlMiddleware = createMiddleware(routing);

export default function middleware(request: NextRequest) {
  const response = intlMiddleware(request);
  // Evaluated per request, so S3_PUBLIC_ENDPOINT can be set when the container starts.
  response.headers.set(
    "Content-Security-Policy",
    buildCsp({
      isDev: process.env.NODE_ENV !== "production",
      s3Origin: resolveS3Origin(process.env),
    }),
  );
  return response;
}

export const config = {
  // Pages only: skip the API proxy, Next internals, the MSW worker and static files.
  matcher: ["/((?!api|_next|_vercel|mockServiceWorker\\.js|.*\\..*).*)"],
};
