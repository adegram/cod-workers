# Progress

Last updated: 16 December 2026.

## Done

| Phase | What works |
|---|---|
| 1. Foundation | Sign-up with approval, sign-in by SMS code, departments and roles, separate portal and backoffice |
| 2. Check-in | Services, entrance QR screen that changes every 10 seconds, scanning, usher sign-in by name or Worker ID |
| 3. Backoffice and records | My record, excuses, overview, department view, follow-ups, workers, departments, CSV reports |

After Phase 3, backoffice sign-in was limited to the head pastor and the admin. Workers and HODs use the portal only.

## Built but switched off, for a later update

- HODs, and the head pastor as super admin (`LEADER_ROLES_ENABLED`)
- Geofence (`CHURCH_LATITUDE`, `CHURCH_LONGITUDE`)

## Not tested for real yet

- Scanning with a phone camera (needs an https address)
- SMS through Termii (codes only print in the terminal so far)
- Google sign-in (tested only with Google's reply faked)

## Before going live

Step by step: [deployment-instructions.md](../deployment-instructions.md).

- Hosting for the portal, backoffice, API and database
- A Termii account and sender ID, and a Google OAuth client if Google sign-in is wanted
- Real phone numbers for the head pastor and the admin, then `pnpm db:setup`
- Church leadership's approval of how workers' data is used

## On hold

- Mobile app
