import { proxyToApi } from "@/lib/api-proxy";

// Runtime reverse proxy to the NestJS API: keeps the httpOnly cookie first-party and reads
// API_PROXY_TARGET when the request arrives (works in a pre-built container image).
export const dynamic = "force-dynamic";

const handler = (request: Request) => proxyToApi(request, process.env.API_PROXY_TARGET);

export {
  handler as GET,
  handler as POST,
  handler as PUT,
  handler as PATCH,
  handler as DELETE,
  handler as HEAD,
  handler as OPTIONS,
};
