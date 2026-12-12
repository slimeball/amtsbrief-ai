# ADR 0002 — v1 known trade-offs

Date: 2026-12-13 · Status: Accepted

Deliberate shortcuts in v1, each with the reason and the planned fix.

| Trade-off                                                                                                          | Why accepted in v1                                                                                                     | Planned fix                                                                      |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **No server-side JWT revocation.** Logout clears the cookie; a stolen token stays valid until it expires (7 days). | No session table keeps v1 stateless and simple. The httpOnly cookie already blocks XSS token theft.                    | v2: Redis denylist keyed by `jti`, or a short access token plus a refresh token. |
| **CSP allows `'unsafe-inline'` for scripts.**                                                                      | Next.js inline bootstrap scripts need it unless every request gets a nonce.                                            | Nonce-based CSP generated in middleware; drop `'unsafe-inline'`.                 |
| **Progress by polling (every 2 s), not SSE.**                                                                      | Easier to build, test and proxy.                                                                                       | v2: SSE endpoint per letter.                                                     |
| **Presigned URLs need storage reachable by the browser.**                                                          | Avoids streaming files through the API.                                                                                | Behind a CDN or reverse proxy in production.                                     |
| **`sourceQuote` may match the PII-masked text.**                                                                   | The LLM only sees masked text. The API restores the original values before saving, so the UI never shows placeholders. | —                                                                                |
