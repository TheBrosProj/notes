# Focus — personal productivity

A calm, focused productivity app: a Pomodoro focus timer with session history, natural-language tasks with projects and subtasks, autosaving markdown notes, and a streaming AI assistant.

Live at https://prod.nandanvarma.com.

## Features

- **Focus timer** (`/`): customizable focus / short break / long break lengths, long-break interval, auto-start options, gentle completion chime, browser notifications, live tab-title countdown, keyboard shortcuts (Space, R, S, 1–3), task linking, and persisted session history. The timer keeps running across pages.
- **Tasks** (`/tasks`): quick add with natural-language due dates (`tomorrow 5pm`, `next friday`, `in 3 days`, `Dec 20`, `2027-01-05`), priorities (`!high`), projects (`#Work`), tags (`@errand`); Today / Upcoming / All / Completed views; project filter; drag-and-drop reordering plus accessible Move up / Move down actions; subtasks; optimistic updates.
- **Notes** (`/notes`): markdown editor with toolbar and rendered preview, debounced autosave, search, pinning, delete confirmation.
- **AI assistant** (in notes): stream summaries or extract tasks from a note, insert summaries back into the note, or bulk-add suggested tasks. Rate limited per user via the Cloudflare Workers Rate Limiting binding (10 requests / 60s) and input capped at 12,000 characters.
- **Command palette** (`⌘K` / Ctrl+K): navigate, start/pause/reset the timer, create tasks/notes, search tasks and notes, toggle theme, sign out.
- **Settings** (`/settings`): account, light/dark/system theme, and the browser-extension blocklist (de-emphasized; see below).
- Responsive mobile-first layout with bottom navigation, light/dark themes, reduced-motion support, visible focus rings, and WCAG AA contrast.

## Stack

- **Framework**: [vinext](https://github.com/cloudflare/vinext) (Pages Router) on Vite, deployed as a Cloudflare Worker (`productivity`)
- **UI**: React 19, Tailwind CSS 4, shadcn/ui (Base UI + `cn`), lucide-react, motion, sonner
- **Data fetching**: TanStack Query (optimistic updates), zod 4 validation
- **Auth**: Firebase Auth modular v12 (email/password + Google); ID tokens verified server-side with `jose` against Google's securetoken JWKS
- **Database**: Neon Postgres via Cloudflare Hyperdrive + Prisma ORM 7 (`@prisma/adapter-pg` + `pg`, WASM query compiler, no Rust query engine in the Worker)
- **AI**: OpenAI SDK streaming chat completions (`gpt-4o-mini`)
- **Tooling**: TypeScript, ESLint flat config, Vitest

## Getting started

```bash
pnpm install
cp .env.example .env.local   # fill in NEXT_PUBLIC_FIREBASE_* client config
cp .dev.vars.example .dev.vars   # set OPENAI_API_KEY for local Worker dev
pnpm dev                         # http://localhost:3001
```

For local database access, set `HYPERDRIVE_DEV_CONNECTION_STRING` or use the default local string
`postgres://postgres:postgres@localhost:5432/notes`. Apply migrations locally with `DATABASE_URL=... pnpm db:migrate`.

## Environment & Worker bindings

Build-time public Firebase config (inlined at build; see `.env.example`):

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (also used to verify ID tokens server-side)
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`

Cloudflare Worker bindings in `cloudflare.config.ts`:

- `HYPERDRIVE` — Hyperdrive config `438cf151cea04a84b3b5d1e6af04a2fa` (query caching is disabled on the Cloudflare configuration; the Worker does not enable Workers Cache)
- `OPENAI_API_KEY` — secret (`bindings.secret()`)
- `AI_RATE_LIMITER` — Workers Rate Limiting binding (namespace `2001`, 10 requests / 60 seconds)

`DATABASE_URL` is not a runtime binding. It is only needed for Prisma CLI operations. `DIRECT_URL` is removed from runtime/schema.

## Database & migrations

Schema lives in `prisma/schema.prisma`; SQL migrations live in `prisma/migrations/`.
The rewrite migration (`20261217000000_rewrite/migration.sql`) drops the legacy `users`/`notes`/`todos` tables
(no production data) and creates `users`, `projects`, `tasks`, `subtasks`, `notes`, `focus_sessions`.

```bash
DATABASE_URL="postgresql://..." pnpm db:migrate   # prisma migrate deploy
```

Migrations are committed but were **not** applied to the remote database by the rewrite work.

## API & security

Every `/api/*` route verifies the Firebase ID token in `Authorization: Bearer <token>` (signature, issuer, audience,
expiry, `auth_time`, `iat`, `sub`) and scopes all reads/writes to the verified `sub`. Missing/invalid tokens return
`401`; cross-user path ids return `403`; mismatched ownership returns `404`; validation errors return `400`.

- `GET/POST /api/tasks`, `PATCH/DELETE /api/tasks/:id`, `POST /api/tasks/reorder`, `POST /api/tasks/bulk`
- `POST /api/projects`
- `GET/POST /api/notes`, `GET/PATCH/DELETE /api/notes/:id`
- `GET/POST /api/focus-sessions`
- `POST /api/ai` (streaming `text/plain`, rate limited per user)
- `GET/PUT/DELETE /api/blocklist/:auth_id` and `GET/POST /api/note/:auth_id` — kept for the companion
  [TheBrosProj/extension](https://github.com/TheBrosProj/extension) browser extension. The blocklist UI lives under
  Settings and is de-emphasized because the blocklist is only meaningful with that extension. The extension must send
  the Firebase `Authorization: Bearer <idToken>` header (the old extension did not).

### Test-only auth path

For end-to-end tests and screenshots only, building with `NEXT_PUBLIC_E2E_MOCK_AUTH=1` and `E2E_MOCK_AUTH=1`
enables a mock user (`e2e-user`) and mock token (`e2e-mock-token`). The Worker binding is only emitted when
`E2E_MOCK_AUTH=1` is set at build time; production builds do not include it. Unit/API tests use a mocked
`verifyFirebaseIdToken` path with an in-memory fake Prisma client.

## Scripts

```bash
pnpm dev         # local Worker dev server (port 3001)
pnpm build       # prisma generate && vite build
pnpm start       # preview the built Worker locally
pnpm deploy      # vinext-cloudflare deploy
pnpm typecheck   # prisma generate + cf workers types + vinext typegen + tsc
pnpm lint        # ESLint
pnpm test        # Vitest (server logic + API flows)
```

## Deploy

```bash
pnpm exec cf auth login
pnpm exec cf deploy
```

Ensure `NEXT_PUBLIC_FIREBASE_*` build-time variables are set in the build environment, and `OPENAI_API_KEY` is set as
a Worker secret.
