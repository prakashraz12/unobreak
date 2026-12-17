# UNO — Monorepo

An online UNO game built as a [Turborepo](https://turborepo.dev) monorepo. Play solo against bots, 1v1 duels, 2v2 teams, or private rooms with friends — with real-time multiplayer over WebSockets.

## What's inside?

### Apps

- `apps/web` — the game client, a [Next.js](https://nextjs.org/) app (port `3000`). Contains the menu, lobby, matchmaking, and the game table UI.
- `apps/backend` — the game server, a [NestJS](https://nestjs.com/) app. Handles auth, matches, friends/invites, and real-time game sessions.

### Packages

- `@repo/game-engine` — the shared UNO rules engine (cards, turns, penalties, win conditions) used by both client and server.
- `@repo/socket` — typed socket provider/hooks shared across apps.
- `@repo/ui` — shared React components (buttons, etc.).
- `@repo/eslint-config` — shared ESLint configuration.
- `@repo/typescript-config` — shared `tsconfig.json`s used throughout the monorepo.

Everything is written in [TypeScript](https://www.typescriptlang.org/).

## Getting started

Requires Node.js `>=24` and `pnpm` (see `packageManager` in `package.json`).

```sh
pnpm install
```

### Develop

Start the web app:

```sh
pnpm dev
```

Start the backend separately with `pnpm --dir apps/backend start:dev`, or use
Docker as described below. The backend needs PostgreSQL and a populated
`apps/backend/.env` file.

To filter the web task:

```sh
pnpm dev --filter=web
```

### Local backend with Docker

Create `apps/backend/.env` from `apps/backend/.env.example` and set
`JWT_SECRET` to a random string of at least 32 characters. Then run:

```sh
docker compose -f compose.local.yaml up -d --build
```

This starts PostgreSQL on `localhost:5434` and the API on `localhost:3001`.
The backend applies migrations on startup. Set
`NEXT_PUBLIC_API_BASE_URL=http://localhost:3001` in `apps/web/.env.local`,
then run `pnpm dev` for the web app at `http://localhost:3000`.

After backend code changes, rerun `docker compose -f compose.local.yaml up -d --build`.
Stop the containers with `docker compose -f compose.local.yaml down`.

### Build

```sh
pnpm build
```

Or a single package:

```sh
pnpm build --filter=web
```

### Deploy the API on Cloudflare Workers Free

The backend Worker runs the NestJS API and Socket.IO WebSocket transport in a
SQLite-backed Durable Object. It uses one object because the existing lobby
and active game timers share process memory. PostgreSQL remains the application
database.

From `apps/backend`, run `pnpm migration:run` against the PostgreSQL database
with `DATABASE_URL` in the local `.env` file. For deployment,
put `DATABASE_URL` and `JWT_SECRET` in a private dotenv file outside the checkout. Cloudinary
credentials in that file enable custom avatar uploads.

From the workspace root, build the backend before invoking Wrangler. Use the
Node bundling platform so TypeORM loads its PostgreSQL driver.

```sh
pnpm --filter backend... run build
WRANGLER_BUILD_PLATFORM=node pnpm dlx wrangler@4.173.1 deploy \
  --secrets-file /path/to/backend.env
```

For Workers Builds, use the repository root and `main` as the production branch.
Use the following build command.

```sh
pnpm --filter backend... run build && pnpm --filter backend... --if-present run test
```

Set the deploy command to `bash scripts/deploy-cloudflare-backend.sh` and add
`BACKEND_MIGRATION_DATABASE_URL` as a production build secret. The script applies
pending PostgreSQL migrations before deploying the Worker. Keep preview builds
off for this production setup.

Check `/health` on the deployed Worker before pointing a web build at it. The
web build reads the API URL from `NEXT_PUBLIC_API_BASE_URL`. Set `CORS_ORIGIN`
in the Worker config to the web origins that should use this backend.

### Lint, format, typecheck

```sh
pnpm lint
pnpm format        # write
pnpm format:check  # check only
pnpm check-types
```

## Useful links

- [Turborepo tasks](https://turborepo.dev/docs/crafting-your-repository/running-tasks)
- [Filtering](https://turborepo.dev/docs/crafting-your-repository/running-tasks#using-filters)
- [Configuration options](https://turborepo.dev/docs/reference/configuration)

## License

[MIT](./LICENSE)
