# City of David Workers Portal

Digital attendance for church workers at RCCG City of David, replacing the paper sign-in book.
Built for one parish. Other parishes will fork this repo and run their own copy.

Read these before planning or writing code:
- `docs/PRODUCT_SPEC.md`: users, roles, flows, rules (the source of truth for behaviour)
- `docs/ARCHITECTURE.md`: stack, monorepo layout, data model, API, auth, QR signing
- `docs/SCREENS.md`: every screen, with its design PNG in `docs/design/`
- `docs/PROGRESS.md`: what is done, what is switched off and what is left. Update it when that changes

## Non-negotiables

- One backend (Hono API) and one Postgres database serve every client. The web apps are the priority; the Expo mobile app is on hold. No business logic in clients.
- Two separate web apps, updated and deployed independently: `apps/portal` (workers and ushers) and `apps/backoffice` (the head pastor and the admin). They never import from each other; anything both need goes in `packages/ui`. A change to `packages/*` or `apps/api` affects both, so check both.
- Single parish: no `parish_id` and no tenancy code. Parish-specific values (name, logo text, timezone, worker code prefix) live in `packages/core/src/parish.ts` so a fork is easy to rebrand.
- Access is enforced on the server for every query. For now only the head pastor and the admin (the developer who built this) can sign in to the backoffice, and nobody can be given that access through the app. All workers and HODs use the portal, with no HOD privileges. The usher at the entrance uses the admin account to show the QR screen. Never rely on hiding things in the UI.
- Nobody gets in unapproved: people who sign up stay `pending` until an admin approves them.
- No photos anywhere: initials only.
- Check-in time is the server's time. The client never sends a timestamp it chose.
- The web apps have **no offline mode**. Don't add service workers, IndexedDB queues or sync.
- Phone-first UI: design at 390 px wide; touch targets at least 44 px.
- Match the designs in `docs/design/` (colours, type, layout). Tokens are in `docs/SCREENS.md`.

## Saved for a later update

Built and tested, but off. Don't turn them on, remove them or mention them in the UI unless asked.

- **Leader roles** (`LEADER_ROLES_ENABLED`): HODs who see only their own department, and the head pastor as super admin who appoints HODs and gives or removes admin access.
- **Geofence** (`CHURCH_LATITUDE`, `CHURCH_LONGITUDE`): checking the phone is at church when someone scans. Until then, only the code changing every 10 seconds stops shared QR photos.

## Stack (decided)

TypeScript everywhere · Turborepo + pnpm · Next.js (App Router) + Tailwind + shadcn/ui + TanStack Query for web · Hono + Zod for the API · Drizzle ORM + Postgres (Neon) · Better Auth with phone-number OTP (SMS via Termii) and Google sign-in · pg-boss for background jobs · Vitest for tests · GitHub Actions for CI.

## Working agreements

- Build in the phases in `docs/ARCHITECTURE.md`. Finish and test a phase before starting the next.
- Shared Zod schemas and types live in `packages/core`; the DB schema lives in `packages/db`.
- Every API route: validate input with Zod, check the session, account status and role, and keep the department scoping (`departmentScope`) that HODs will need.
- Write tests for check-in rules (token validity window, duplicates, late cutoff, role scoping).
- Keep secrets in `.env` files that are gitignored; commit `.env.example`.
- Propose a plan and wait for my OK before large changes (new packages, schema changes, auth).

## Commands

First time: `sudo corepack enable pnpm`, `pnpm install`, copy `.env.example` to `.env` and set `BETTER_AUTH_SECRET`, start Docker, then `pnpm db:up && pnpm db:migrate && pnpm db:seed`.

| Command | What it does |
|---|---|
| `pnpm dev` | Everything: portal on http://localhost:3000, backoffice on :3001, API on :4000. SMS codes print in this terminal |
| `pnpm dev:portal` / `pnpm dev:backoffice` | One web app plus the API |
| `pnpm build:portal` / `pnpm build:backoffice` | Build one web app |
| `pnpm test` | All tests. Needs `pnpm db:up`; uses its own `cod_workers_test` database |
| `pnpm lint` / `pnpm typecheck` / `pnpm build` | What CI runs, along with the tests |
| `pnpm format` | Prettier |
| `pnpm db:up` / `pnpm db:down` | Start or stop local Postgres (port 5433) |
| `pnpm db:generate --name <change>` | Write a migration after editing `packages/db/src/schema.ts` |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:seed` | **Wipes** the local database and adds sample people. Refuses any other database |
| `pnpm db:setup` | Real database, once: creates the departments, the head pastor (`HEAD_PASTOR_PHONE`) and the admin (`ADMIN_NAME`, `ADMIN_PHONE`). Safe to run again |

Trying check-in locally: the seed adds a "Practice Service" that is open all day. Open `/display` in the backoffice as the admin, then use **Simulate a scan** in the portal, or a real camera. Phones only allow the camera and location over https, so testing on a phone needs an https address (a deployment or a tunnel), not `http://192.168…`. Re-seed if the practice service is from an earlier day.

After editing the schema, `pnpm db:generate` may ask whether a column was renamed; run it in a real terminal.
