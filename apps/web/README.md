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

| Script      | What it does                                         |
| ----------- | ---------------------------------------------------- |
| `dev`       | Next dev server on :3000                             |
| `dev:mock`  | Same, with `NEXT_PUBLIC_API_MOCKING=enabled`         |
| `build`     | Production build (`output: "standalone"` for Docker) |
| `start`     | Serve the production build on :3000                  |
| `typecheck` | `next typegen && tsc --noEmit`                       |
| `lint`      | ESLint (repo baseline + next + jsx-a11y)             |
| `test`      | Vitest component/unit tests incl. axe checks         |

## Environment

| Variable                   | Default    | Purpose                                                        |
| -------------------------- | ---------- | -------------------------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL` | `/api/v1`  | Base path the browser calls                                    |
| `API_PROXY_TARGET`         | –          | If set, `/api/v1/*` is rewritten to this origin (e.g. the API) |
| `NEXT_PUBLIC_API_MOCKING`  | `disabled` | `enabled` starts the MSW worker (`src/mocks`)                  |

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
