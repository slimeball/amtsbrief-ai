# @amtsbrief/web

Next.js 15 (App Router) frontend for AmtsBrief AI: upload a German official letter, follow its processing status, and read
the extracted deadlines, amounts and a plain-language explanation in English, Chinese or simple German.

## Stack

Next.js 15 · React 19 · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui primitives · next-intl (en/de/zh) · TanStack
Query · zod (via `@amtsbrief/shared`) · MSW · Vitest + Testing Library + vitest-axe.

## Run

```bash
pnpm install                      # from the repo root
cp apps/web/.env.example apps/web/.env.local

# A) No backend needed: in-browser mock of docs/api.md
pnpm --filter @amtsbrief/web dev:mock     # http://localhost:3000, sign in as demo@example.com / demo-password

# B) Against the NestJS API (proxied same-origin so the httpOnly cookie works)
API_PROXY_TARGET=http://localhost:4000 pnpm --filter @amtsbrief/web dev
```

| Script      | What it does                                                        |
| ----------- | ------------------------------------------------------------------- |
| `dev`       | Next dev server on :3000                                            |
| `dev:mock`  | Same, with `NEXT_PUBLIC_API_MOCKING=enabled`                        |
| `build`     | Production build (`output: "standalone"` for Docker)                |
| `start`     | Serve the standalone production build on :3000 (`PORT`, `HOSTNAME`) |
| `postbuild` | Copies `.next/static` and `public` into the standalone output       |
| `typecheck` | `next typegen && tsc --noEmit`                                      |
| `lint`      | ESLint (repo baseline + next + jsx-a11y)                            |
| `test`      | Vitest component/unit tests incl. axe checks                        |

## Environment

| Variable                   | When    | Default                 | Purpose                                                                                             |
| -------------------------- | ------- | ----------------------- | --------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL` | build   | `/api/v1`               | Base path the browser calls                                                                         |
| `API_PROXY_TARGET`         | runtime | –                       | Origin the built-in `/api/v1/**` proxy forwards to (e.g. `http://api:4000`)                         |
| `S3_PUBLIC_ENDPOINT`       | runtime | `http://localhost:9000` | Origin of presigned file URLs; added to CSP `img-src` (`NEXT_PUBLIC_S3_PUBLIC_ORIGIN` also works)   |
| `NEXT_PUBLIC_API_MOCKING`  | build   | `disabled`              | `enabled` bundles the MSW worker (`src/mocks`) and demo credentials; otherwise they are tree-shaken |

### Runtime API proxy (containers)

The browser only talks to same-origin `/api/v1`, so the httpOnly `ab_session` cookie stays first-party.
`src/app/api/v1/[...path]/route.ts` forwards those requests to `API_PROXY_TARGET`, **read on every request** — one
built image works in any environment (Next `rewrites` would freeze the target at build time). Uploads are streamed,
the `302` of `GET /letters/:id/file` and all `Set-Cookie` headers are passed through. Without a target it answers
`502 INTERNAL_ERROR`.

```bash
docker run -e API_PROXY_TARGET=http://api:4000 -e S3_PUBLIC_ENDPOINT=https://files.example.eu -p 3000:3000 amtsbrief-web
```

### Security headers

`src/middleware.ts` sets a per-request `Content-Security-Policy` (`default-src 'self'`, `frame-ancestors 'none'`,
`object-src 'none'`, `img-src` = self + data/blob + the S3 origin; `unsafe-eval` and websockets only in dev).
`next.config.ts` adds `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY` and
`Permissions-Policy`. Scripts still need `'unsafe-inline'` for Next's bootstrap snippets; a nonce-based policy would
make every page dynamic (tracked as a follow-up). `public/mockServiceWorker.js` is a static MSW file and is shipped but inert unless mocking is enabled.

## Structure

```
src/app/[locale]/        routes: /, /login, /register, /letters, /letters/new, /letters/[id]
src/components/          feature components (+ ui/ for shadcn primitives)
src/lib/api/             typed client (zod-validated), error mapping, TanStack Query hooks
src/mocks/               MSW handlers + fabricated Finanzamt letter (mirrors samples/finanzamt-fabricated-01)
messages/{en,de,zh}.json all UI copy
```

URLs have **no locale prefix**; the language comes from the `NEXT_LOCALE` cookie (set by the language switcher), then
`Accept-Language`, then English. `@amtsbrief/shared` is consumed from source (webpack alias + `transpilePackages`), so
no prior build of the package is needed.

## Mock behaviour

- State is kept in `localStorage` (`amtsbrief.mock-db.v1`); a demo user with one READY letter is seeded.
- Uploads go `UPLOADED → OCR_PROCESSING → ANALYZING → READY` over ~7 s. File names containing `fail` end in `FAILED`;
  `too-many-pages` returns `422 TOO_MANY_PAGES`. Files > 10 MB → 413, other types → 415.
- Explanations answer `202 GENERATING` for ~1.5 s per language, then 200 (then cached client-side).

## Accessibility (WCAG 2.2 AA target)

Skip link, landmark structure, labelled controls, focus moved to `<main>` on navigation and to error summaries on
failed submits, `aria-live` status announcements while polling, urgency shown with colour **and** icon **and** text,
keyboard-operable upload (visually hidden but focusable `<input type="file">`, plus a camera button on touch devices),
source quotes revealed on hover/focus and exposed as the item's accessible description, native `<dialog>` for delete
confirmation. Component tests run axe (contrast is checked in Playwright, since jsdom can't compute colours).

## Production / standalone

`next.config.ts` uses `output: "standalone"`, and `next start` refuses that mode (warning, and it is not the
standalone server). So `pnpm --filter @amtsbrief/web start` runs `scripts/start-standalone.mjs`, which starts
`.next/standalone/apps/web/server.js`. The standalone output does not contain static assets, so `postbuild`
(`scripts/prepare-standalone.mjs`) copies `.next/static` → `.next/standalone/apps/web/.next/static` and
`public` → `.next/standalone/apps/web/public`.

Environment: `PORT` (default 3000), `HOSTNAME` (default `0.0.0.0`), plus the runtime variables above.

**Bind host must match the access host.** With `HOSTNAME=127.0.0.1`, opening `http://localhost:3000/login`
redirect-loops (the locale middleware redirects to `http://localhost:…`, which is served as a different host and
redirects again). Leave `HOSTNAME` unset (`0.0.0.0`, reachable as both `localhost` and `127.0.0.1`), or use the
same name in the URL that you bound to. In containers `0.0.0.0` is required anyway.

### Dockerfile (recommended; Dockerfiles are owned by brief-qa)

```dockerfile
# build stage (repo root as context)
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @amtsbrief/web build          # runs postbuild: copies static + public into standalone

# runtime stage
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /repo/apps/web/.next/standalone ./          # includes apps/web/server.js + node_modules
# If postbuild did not run, copy these two explicitly:
# COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
# COPY --from=build /repo/apps/web/public ./apps/web/public
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
```

Set `API_PROXY_TARGET` (and `S3_PUBLIC_ENDPOINT` for the CSP) at container start, not build time.
