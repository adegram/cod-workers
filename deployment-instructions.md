# Deployment instructions

How to put the Workers Portal online. Written 16 December 2026. Hosts change their screens and prices, so check both as you go.

**Tested on a Mac:** a fresh copy of the code installs, builds, migrates an empty database, creates the first accounts and starts the API in production mode. **Not tested yet:** the steps on Render, Neon and Termii themselves.

## What you are setting up

| Piece | Where | Who can reach it |
|---|---|---|
| Portal (`apps/portal`) | Render web service | Everyone, at for example `https://portal.yourchurch.org` |
| Backoffice (`apps/backoffice`) | Render web service | Sign-in is limited to the head pastor and the admin, at for example `https://backoffice.yourchurch.org` |
| API (`apps/api`) | Render private service | Only the two web apps |
| Database | Neon Postgres | The API, and you during setup |
| Sign-in codes | Termii | Sends the SMS |

The browser only ever talks to the portal or the backoffice. They pass `/api` requests on to the API, so the API needs no public address.

Render is one choice, not a requirement. Any host works if it runs Node 24, gives https, and passes the original web address on to the API. That last part matters: the backoffice sign-in rule depends on it (see check 3 in step 7).

## Before you start

- [ ] A domain name you control
- [ ] Render, Neon and Termii accounts. Use paid Render services: free web services sleep when idle and can't receive private requests
- [ ] The head pastor's and the admin's real phone numbers, which receive their sign-in codes
- [ ] Church leadership's approval of how workers' data is used (Nigeria Data Protection Act)
- [ ] A green tick at https://github.com/adegram/cod-workers/actions

**Start Termii first.** It has to approve your sender ID (the name shown on the SMS), and that can take time. Ask them to turn on the **DND** route too, because the app sends codes through it. Without working SMS, nobody can sign in by phone.

## 1. Database (Neon)

1. Create a project with **Postgres 17**, in a region close to the one you'll use on Render.
2. Copy the **direct** connection string, the one without `-pooler` in its address.
3. Check which backups or restore history your plan includes. This database will be the only attendance record.

## 2. Production settings file

In the project folder on your Mac, create `.env.production`. Git ignores it. Keep a copy in a password manager and never paste it into a chat or email.

```
DATABASE_URL='the Neon connection string'
HEAD_PASTOR_PHONE='080...'
ADMIN_NAME='Full name'
ADMIN_PHONE='080...'
```

Keep the quotes: the connection string contains characters the terminal would otherwise misread. You can also add `HEAD_PASTOR_EMAIL` and `ADMIN_EMAIL`, which Google sign-in needs.

## 3. Create the tables and first accounts

From the project folder, create the tables:

```bash
(set -a; . ./.env.production; set +a; pnpm db:migrate)
```

Then add the departments, the head pastor and the admin:

```bash
(set -a; . ./.env.production; set +a; pnpm db:setup)
```

You should see `Migrations applied.` and then `Departments, head pastor and admin are in place.` Both are safe to run again. Never use `pnpm db:seed` here: it is for sample data on your Mac, and refuses other databases.

## 4. API (Render private service)

Create a **private service** from `adegram/cod-workers`, branch `main`. Frankfurt is probably the nearest Render region to Lagos. All three services must be in the **same region and workspace**.

| Setting | Value |
|---|---|
| Root directory | leave empty |
| Build command | `pnpm install --frozen-lockfile --prod=false && pnpm --filter @cod/api build` |
| Pre-deploy command | `pnpm db:migrate` |
| Start command | `pnpm --filter @cod/api start` |

Environment variables:

| Name | Value |
|---|---|
| `NODE_VERSION` | `24` |
| `PORT` | `4000` |
| `DATABASE_URL` | the Neon connection string, without quotes |
| `PORTAL_URL` | `https://portal.yourchurch.org` |
| `BACKOFFICE_URL` | `https://backoffice.yourchurch.org` |
| `BETTER_AUTH_SECRET` | a new secret, see below |
| `SMS_PROVIDER` | `termii` |
| `TERMII_API_KEY` | from Termii |
| `TERMII_SENDER_ID` | your approved sender ID |
| `TERMII_BASE_URL` | the base URL on your Termii dashboard, if it isn't `https://api.ng.termii.com` |

Make the secret with this command. Don't reuse the one in your local `.env`. Changing it later signs everyone out.

```bash
openssl rand -base64 32
```

Leave `LEADER_ROLES_ENABLED`, `CHURCH_LATITUDE` and `CHURCH_LONGITUDE` unset. They belong to a later update.

When it's running, the log says `API on http://localhost:4000`. If a setting is missing, it stops with `Bad environment:` and names it. Copy the service's **internal address** for the next step.

## 5. Portal and backoffice (two Render web services)

Create both from the same repository, branch, region and workspace, with the root directory empty.

| Setting | Portal | Backoffice |
|---|---|---|
| Build command | `pnpm install --frozen-lockfile --prod=false && pnpm build:portal` | `pnpm install --frozen-lockfile --prod=false && pnpm build:backoffice` |
| Start command | `pnpm --filter @cod/portal start` | `pnpm --filter @cod/backoffice start` |
| Health check path | `/sign-in` | `/sign-in` |
| `NODE_VERSION` | `24` | `24` |
| `PORT` | `3000` | `3001` |
| `API_URL` | `http://<API internal address>:4000` | the same |

`API_URL` must start with `http://`, have the port once, and have no slash at the end. It is **built into** the web apps: after changing it, rebuild both. Restarting isn't enough.

## 6. Domains

1. Add `portal.yourchurch.org` to the portal service and `backoffice.yourchurch.org` to the backoffice service.
2. Add the DNS records Render shows you at your domain provider.
3. Wait until both open over **https**. Phones only allow the camera on https.

They must match `PORTAL_URL` and `BACKOFFICE_URL` exactly. Use these addresses from here on, not the `onrender.com` ones: the backoffice rule and Google sign-in recognise only these.

## 7. Check it before telling anyone

1. Open `https://portal.yourchurch.org/api/health`. It should say `{"ok":true}`.
2. Sign in to the backoffice as the admin. The SMS should arrive on `ADMIN_PHONE`.
3. Sign up in the portal with another phone. You should see "Waiting for approval". Then try that number in the **backoffice**: it must be refused at sign-in. If it gets in and sees "You don't have access to this", the host isn't passing the web address on. Fix that before launch.
4. Approve that worker under **Sign-ups**.
5. Create a service that is open now and open **Entrance screen** on the entrance device.
6. Scan the code with an iPhone and an Android phone, and check both names appear.
7. Check there is no **Simulate a scan** button in the portal.

Remember that the entrance device is signed in as the admin, so whoever holds it can open everything in the backoffice. Don't leave it unattended.

## Google sign-in (optional)

Create a **web** OAuth client in Google Cloud with these two redirect URIs:

- `https://portal.yourchurch.org/api/auth/callback/google`
- `https://backoffice.yourchurch.org/api/auth/callback/google`

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the API and redeploy it. It only works for people whose record already has that Google email.

## Updating later

Pushing to `main` deploys automatically if auto-deploy is on. Set it to wait for the GitHub checks if Render offers that. Don't deploy just before or during a service.

To update one app without the other, set each service's **build filters** to these paths:

| Service | Included paths |
|---|---|
| Portal | `apps/portal/**`, `packages/core/**`, `packages/ui/**`, `package.json`, `pnpm-lock.yaml` |
| Backoffice | `apps/backoffice/**`, `packages/core/**`, `packages/ui/**`, `package.json`, `pnpm-lock.yaml` |
| API | `apps/api/**`, `packages/core/**`, `packages/db/**`, `package.json`, `pnpm-lock.yaml` |

If an update changes both the API and a web app, deploy the API first. Migrations run before each API deploy. Rolling back on Render restores the old code but **doesn't undo database changes**, so take a Neon backup or branch before any update with a new migration.

## If something goes wrong

| What you see | Likely cause |
|---|---|
| API log says `Bad environment:` | The setting it names is missing or wrong |
| Build can't find `pnpm`, or uses another version | The project needs the version in `package.json` (`packageManager`). Try adding `corepack enable &&` to the start of the build command |
| Pages open but nothing loads or sign-in fails | `API_URL` is wrong or the services are in different regions. Fix it, then rebuild both web apps |
| No SMS arrives | Look for `SMS failed:` in the API log, then check Termii's balance, sender ID and DND route. Unregistered numbers get no SMS, and the app doesn't say so |
| Camera won't open | The page isn't on https, or the browser was refused camera permission |
| Google says `redirect_uri_mismatch` | The two redirect URIs don't match the real addresses exactly |

## Another parish

Fork the repository, change `packages/core/src/parish.ts`, and follow this guide with that parish's own accounts, database, domain and secret. Never share a database between parishes.
