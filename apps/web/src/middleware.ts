import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // Skip API proxy, Next internals, the MSW worker and static files.
  matcher: ["/((?!api|_next|_vercel|mockServiceWorker\\.js|.*\\..*).*)"],
};
