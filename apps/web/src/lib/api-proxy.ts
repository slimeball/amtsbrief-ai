import { UPLOAD_LIMITS } from "@amtsbrief/shared";

// "expect" (curl sends 100-continue for big bodies) is unsupported by undici fetch.
const DROP_REQUEST = new Set([
  "host",
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
  "expect",
]);
const DROP_RESPONSE = new Set([
  "connection",
  "keep-alive",
  "transfer-encoding",
  "content-encoding",
  "content-length",
]);

function bad(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

/** Room for multipart boundaries, part headers and the optional explainLang field. */
export const MULTIPART_OVERHEAD_BYTES = 64 * 1024;
/** Largest request body the proxy forwards: the shared upload limit plus multipart overhead. */
export const MAX_PROXY_BODY_BYTES = UPLOAD_LIMITS.maxBytes + MULTIPART_OVERHEAD_BYTES;

/**
 * Forwards a same-origin /api/v1/** request to the NestJS API. `target` comes from the
 * API_PROXY_TARGET environment variable read at request time, so one built image works in any
 * environment (unlike next.config rewrites, which are frozen into the build).
 *
 * - request bodies (multipart uploads) are streamed, not buffered
 * - redirects are passed through untouched (GET /letters/:id/file answers 302 to a presigned URL)
 * - every Set-Cookie header is preserved
 */
export async function proxyToApi(
  request: Request,
  target: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  // Reject oversized uploads before reading/forwarding the body (docs/api.md: 413 FILE_TOO_LARGE).
  // Bodies sent without Content-Length (chunked) are still limited by the API itself.
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_PROXY_BODY_BYTES) {
    await request.body?.cancel().catch(() => undefined);
    return bad(413, "FILE_TOO_LARGE", "Request body exceeds the upload limit");
  }

  if (!target) return bad(502, "INTERNAL_ERROR", "API_PROXY_TARGET is not configured");
  const incoming = new URL(request.url);
  let url: URL;
  try {
    url = new URL(incoming.pathname + incoming.search, target);
  } catch {
    return bad(502, "INTERNAL_ERROR", "API_PROXY_TARGET is not a valid URL");
  }

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!DROP_REQUEST.has(key)) headers.set(key, value);
  });
  const hasBody = request.method !== "GET" && request.method !== "HEAD" && request.body !== null;

  let upstream: Response;
  try {
    upstream = await fetchImpl(url, {
      method: request.method,
      headers,
      redirect: "manual",
      cache: "no-store",
      ...(hasBody ? { body: request.body, duplex: "half" } : {}),
    } as RequestInit);
  } catch (error) {
    console.error("api proxy failed", error);
    return bad(502, "INTERNAL_ERROR", "The API is unreachable");
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (key !== "set-cookie" && !DROP_RESPONSE.has(key)) responseHeaders.set(key, value);
  });
  for (const cookie of upstream.headers.getSetCookie())
    responseHeaders.append("set-cookie", cookie);
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}
