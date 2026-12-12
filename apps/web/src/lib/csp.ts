const DEFAULT_S3_ORIGIN = "http://localhost:9000";

/**
 * Origin the browser is redirected to for presigned original-file downloads
 * (GET /letters/:id/file -> 302). Same variable the API uses for presigned URLs.
 */
export function resolveS3Origin(env: Record<string, string | undefined>): string {
  const raw = env.S3_PUBLIC_ENDPOINT || env.NEXT_PUBLIC_S3_PUBLIC_ORIGIN || DEFAULT_S3_ORIGIN;
  try {
    return new URL(raw).origin;
  } catch {
    return DEFAULT_S3_ORIGIN;
  }
}

/**
 * Content-Security-Policy for HTML responses. Next.js injects inline bootstrap scripts, so
 * 'unsafe-inline' is required for scripts unless a per-request nonce is used (which would make
 * every page dynamic). 'unsafe-eval' and ws: are allowed in development only (HMR / React refresh).
 */
export function buildCsp({ isDev, s3Origin }: { isDev: boolean; s3Origin: string }): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", s3Origin],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...(isDev ? ["ws:", "wss:"] : [])],
    "worker-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}
