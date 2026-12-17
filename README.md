# Notes — Productivity App

An application to gather thoughts and work on them: Pomodoro timer, todo list, notes, and AI summarization.

Live at https://prod.nandanvarma.com.

## Stack

- **Framework**: [vinext](https://github.com/cloudflare/vinext) on [Vite](https://vite.dev) (Next.js Pages Router–compatible, deployed as a Cloudflare Worker)
- **UI**: React 19, Chakra UI 2, Tailwind CSS 3
- **Auth**: Firebase Auth (client SDK, modular v12); API routes verify Firebase ID tokens with `jose` against Google's JWKS
- **Database**: Neon Postgres via Cloudflare Hyperdrive + Prisma ORM 7 (`@prisma/adapter-pg` + `pg`, no Rust query engine in the Worker)
- **AI**: OpenAI SDK (summarization route)
- **Tooling**: TypeScript, ESLint (flat config)

## Getting Started

```bash
pnpm install
cp .env.example .env.local   # fill in NEXT_PUBLIC_FIREBASE_* client config
cp .dev.vars.example .dev.vars   # set OPENAI_API_KEY for local Worker dev
pnpm dev:vinext               # http://localhost:3001
```

For local database access, set `HYPERDRIVE_DEV_CONNECTION_STRING` to a local/dev Postgres URL before starting
(otherwise the Hyperdrive dev binding defaults to `postgres://postgres:postgres@localhost:5432/notes`).

## Environment & Worker bindings

Build-time public Firebase config (inlined into the app; see `.env.example`):

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (also used to verify ID tokens server-side)
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`

Cloudflare Worker bindings declared in `cloudflare.config.ts`:

- `HYPERDRIVE` — Hyperdrive configuration `438cf151cea04a84b3b5d1e6af04a2fa`
- `OPENAI_API_KEY` — secret

`DATABASE_URL` is **not** used by the Worker at runtime. It is only needed for Prisma CLI operations (for example
`prisma migrate`/`prisma db push`) against Neon; the existing schema in `prisma/schema.prisma` is unchanged and
must not be pushed without review.

## API authentication

All `/api/*` routes require a Firebase ID token in `Authorization: Bearer <token>`. The server verifies the token
signature, issuer, audience, and expiry against Google's securetoken JWKS (no firebase-admin), derives the user ID
from the verified `sub`, and scopes every note/todo/blocklist/ping query to that user.

## Scripts

```bash
pnpm dev:vinext    # Local Worker dev server (port 3001)
pnpm build:vinext  # Generate Prisma client + build the Worker
pnpm start:vinext  # Preview the built Worker locally
pnpm typecheck     # Prisma generate + cf workers types + vinext typegen + tsc
pnpm lint          # ESLint
```

## Deploy

```bash
pnpm exec cf auth login
pnpm exec cf deploy
```
