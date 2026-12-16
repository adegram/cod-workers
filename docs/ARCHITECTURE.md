# Architecture

## Shape

```
Portal (Next.js, phone-first) ──────────┐
Backoffice (Next.js, + entrance screen) ┼──>  API (Hono)  ──>  Postgres (Neon)
Mobile app (Expo, on hold) ─────────────┘          │
                                                   └──> pg-boss jobs ──> SMS / WhatsApp / push
```

The portal and the backoffice are separate apps with their own addresses and deployments, so one can be updated without touching the other.

One API and one database for every client. Clients hold no business rules.

## Monorepo

```
apps/
  portal/      workers and ushers: sign-in, sign-up, home, scan, my record, usher sign-in
  backoffice/  HODs, admins, head pastor: sign-ups, dashboard, manage, reports, /display entrance screen
  api/       Hono service
packages/
  db/        Drizzle schema, migrations, seed script
  core/      Zod schemas, shared types, QR token sign/verify, status rules (on_time/late)
  ui/        what both web apps share: design tokens, components, sign-in form, API client
```

Turborepo + pnpm workspaces. TypeScript strict mode.

## Data model (first cut)

One parish per deployment, so there is no `parish_id`.

- `departments`: id, name, hod_user_id (nullable; set only by the head pastor)
- `users`: id, worker_code (e.g. COD-0214, unique, given on approval), full_name, phone (unique), whatsapp, email (unique), department_id, other_department, role (`worker` | `usher` | `admin` | `head_pastor`), position (e.g. "Soprano lead"), status (`pending` | `active` | `declined` | `inactive`), consented_at, approved_by, approved_at, deactivated_at, created_at
- `sessions`, `accounts`, `verifications`: Better Auth
- `otp_codes`: phone, code_hash, attempts, ip, expires_at, consumed_at, created_at (hashed SMS codes; also what rate limits count)
- `services`: id, name, opens_at, starts_at, late_after, closes_at. No stored status: a service is open from `opens_at` until `closes_at` by the server's clock, so nothing has to run on time to open or close it
- `attendance`: id (uuid), service_id, user_id, department_id (at the time), checked_in_at (server time), status (`on_time` | `late`), method (`qr` | `usher`), recorded_by (nullable user id). **Unique (service_id, user_id).**
- `excuses`: id, user_id, service_id, reason, status (`pending` | `approved` | `declined`), decided_by, decided_at
- `follow_ups`: id, user_id, contacted_by, contacted_at, note

Absent is not stored per row: it is every active worker with no attendance row for a closed service. Add an index on `attendance(service_id)` and `attendance(user_id)`.

## QR tokens

- The entrance display asks the API for the current token every 10 s: `GET /services/:id/qr` (admin session), and shows each one only until it runs out.
- Token = `serviceId.window.signature`, where `window = floor(unixSeconds / 10)` and `signature = HMAC-SHA256(secret, serviceId + window)`. The secret is kept in env/secret storage.
- On check-in, the server accepts the current window, plus the previous one for its first 5 seconds, and only while the service is open.
- The check-in also carries the phone's location. The server checks it against the church's coordinates and radius, and does not store it. The point and radius come from `CHURCH_LATITUDE`, `CHURCH_LONGITUDE` and `CHURCH_RADIUS_M`; without them there is no geofence. At most 100 m of the phone's own reported uncertainty is allowed for.
- Someone already signed in who scans again just sees their record.
- Sign/verify lives in `packages/core`, so the web display and a future mobile kiosk behave the same.

## API (first cut)

```
POST /auth/otp/request        phone            -> sends SMS code
POST /auth/otp/verify         phone, code      -> session
POST /auth/sign-up            worker details   -> sends SMS code
POST /auth/sign-up/verify     details, code    -> pending account + session
POST /auth/google                              -> Google redirect URL
POST /auth/sign-out
GET  /departments                              public: names for the sign-up form
GET  /config                                   public: is Google on, both web addresses
GET  /me                                       -> user, role, department, HOD of

GET  /sign-ups                                 HOD (own dept) / admin: pending workers
POST /sign-ups/:id/approve    departmentId?    HOD (own dept) / admin
POST /sign-ups/:id/decline                     HOD (own dept) / admin
PUT  /departments/:id/hod     userId | null    head pastor
PUT  /workers/:id/role        role             admin (worker/usher); head pastor (admin)

GET  /services/today                           with the caller's own sign-in
GET  /services/:id/qr                          admin: current token
GET  /services/:id/live                        admin: counts and latest sign-ins
POST /checkins                token, location  worker: sign in by scan -> attendance + profile
POST /checkins/manual         userId, serviceId usher: sign someone in
GET  /workers/search?q=&serviceId=             usher/admin: by worker_code or name

GET  /me/attendance?period=3m|year             worker's own record
GET  /me/upcoming                              coming services with the caller's excuse
POST /excuses                 serviceId, reason before the service starts; again to change it
GET  /excuses                                  HOD (own dept) / admin
PATCH /excuses/:id            status           HOD (own dept) / admin, never their own

GET  /dashboard/overview?serviceId=            HOD (own dept) / admin: totals, departments, trend
GET  /departments/:id/attendance?serviceId=    HOD (own) / admin
GET  /follow-ups                               HOD (own dept) / admin
POST /follow-ups              userId, note     HOD (own dept) / admin: mark as contacted

GET, POST /services, PUT, DELETE /services/:id  admin. POST takes weeks to repeat weekly
GET, POST /workers, PUT /workers/:id           admin
PUT  /workers/:id/status      active | inactive admin
GET  /departments/manage                       admin: with HOD and worker counts
POST /departments, PUT, DELETE /departments/:id admin. DELETE only when unused
GET  /reports/attendance.csv?from=&to=         HOD (own dept) / admin, up to a year
```

Who was expected at a service, and how it went, is worked out in one place: `apps/api/src/roster.ts`. People aren't expected at services from before they were approved or after they were deactivated, and the head pastor isn't counted.

An admin can't edit or deactivate another admin or the head pastor, because whoever sets a phone number can sign in as that person. Changing a phone number or email, or deactivating someone, signs them out everywhere.

Every route validates input with Zod, checks the session, account status and role, and scopes by department for HODs.

### Switched off for now

- `LEADER_ROLES_ENABLED` (default off): while off, nobody is treated as an HOD whatever `departments.hod_user_id` says, `PUT /departments/:id/hod` is refused, and nobody can give or remove admin access. So routes marked HOD are for admins only.
- The geofence is off while `CHURCH_LATITUDE` and `CHURCH_LONGITUDE` are empty.

The backoffice refuses to start a session for anyone who may not use it (`mayUseBackoffice`), by phone or Google. Routes check roles as well.

`/config` tells the web apps which are on. `apps/api/test/launch.test.ts` tests the app as it runs now; the other API tests run with both on.

## Auth

Better Auth with phone-number OTP (SMS through Termii) and Google. Google never creates an account: it only signs in a worker whose record already has that email. Sessions are 90-day rolling cookies; each web app proxies `/api/*` to the API so they stay first-party. The portal and the backoffice have separate addresses, so people sign in once on each (on localhost they share a cookie, because cookies ignore ports). Role and status are read from the database on every request. OTP requests are limited per phone and, loosely, per IP (church Wi-Fi shares one address).

## Jobs (pg-boss)

Not needed yet: services open and close by the clock, and follow-ups are worked out when asked for. Later: weekly HOD summaries; later, push reminders for the mobile app.

## Hosting

Portal and backoffice as two Vercel projects, with root directories `apps/portal` and `apps/backoffice`. API in a container (Fly.io or AWS App Runner) in the same region as the database (Neon, Frankfurt). Sentry for errors. GitHub Actions: lint, typecheck, test, build.

## Phases

What is done and what is left: `docs/PROGRESS.md`.

1. **Foundation**: monorepo, DB schema + migrations + seed (12 departments, head pastor, sample workers), auth with phone OTP and Google, worker sign-up and approval, `/me`, roles.
2. **Check-in**: services, entrance display with rotating QR, scan + recognised flow, geofence, usher sign-in by ID or name, tests for the rules.
3. **Backoffice and records**: My record and the worker home stats, pastor overview, HOD department view, follow-ups, excuses, workers/services admin, CSV export.
4. **Mobile app**: on hold.
