# Product spec: City of David Workers Portal

> **For now:** HODs, the head pastor's super admin powers and the geofence are built but switched off, for a later update. Only the head pastor and the admin use the backoffice, with the same access to every department, and they do everything described below for HODs. Everyone else, HODs and ushers included, uses the Workers Portal and is refused at the backoffice sign-in. The usher at the entrance uses the admin account to show the QR code there. The admin account is created with `pnpm db:setup`, not in the app.

## Problem

Workers (choir, ushers, media, children's church, protocol, sanctuary, prayer, follow-up, …) sign a paper book at each service. Leaders can't easily see who came, who was late, or who has been missing for weeks.

## Goals

- Signing in is faster than the book: one scan, about a second.
- The head pastor sees attendance across all departments; each HOD sees their own department.
- Absent workers get followed up quickly.
- Later: other RCCG parishes fork this app and run their own copy.

## Users and roles

| Role | Can do |
|---|---|
| Worker | Sign in to a service (scan), see own record, send an excuse ahead of a service |
| Usher | Everything a worker can, plus sign a worker in by Worker ID or name at the door |
| HOD | Everything a worker can, plus their own department only: see attendance, approve sign-ups, handle excuses and follow-ups |
| Admin | See all departments, manage services, departments, workers and ushers, sign workers in, handle excuses and follow-ups |
| Head pastor (Pastor AO Agbolade Okenla) | Everything an admin can, plus the only person who can appoint HODs and grant or remove admin access |

HOD is an appointment on a department, not a role, so an HOD can also be an usher or an admin. Nobody is an HOD or admin by default.

One account per person, signed in with their phone number or Google. A person's role decides what they see. Someone who is both a worker and a leader can switch between "My attendance" and "Backoffice".

## Departments

Sunday School, Choir, Usher, Evangelism, Counselling, Prayer, Sanitation, Media, Drama, Protocol, Welfare, Foyer. A worker can also pick **Others** and type the name; only admins can approve those, by assigning a real department.

## Joining: worker sign-up

1. A new worker opens **Sign up** and enters: full name, phone number, email address, department (or Others), position in the department (optional), WhatsApp number if different (optional), and agrees to how their data is used.
2. They confirm the phone number with a 6-digit SMS code.
3. The account is created as **pending**. They see a "waiting for approval" screen and nothing else.
4. The admin or the head pastor approves or declines (and the department's HOD, once HODs are switched on). Sign-in codes always go to the phone number of the account being signed in to. On approval the worker gets the next Worker ID (for example COD-0215).

## Core flow: signing in at a service

1. Before a service, an admin creates (or a schedule generates) the service: name, date, start time, and when sign-in opens and closes, and the late cutoff. The same service can be repeated weekly for up to a year. A Sunday service can start at any time; the default cutoff is **late after 7:30 AM**.
2. A screen at the entrance (TV or tablet, signed in with the admin account) shows a QR code that **changes every 10 seconds**. The code is a signed token for that service and time window.
3. The worker opens the app, taps **Scan to sign in**, and scans the code.
4. The server checks the token (signature, service, time window) and that the phone is at the church (see Stopping shared QR photos), records the attendance with the **server's time**, and works out the status: `on_time` if at or before the cutoff, else `late`.
5. The app shows the **recognised** screen: tick, the worker's name, initials, department, Worker ID, time signed in, status, and the last 8 Sundays.
6. The entrance screen's live feed shows the worker's name too.

Rules:
- One attendance per worker per service. Scanning again shows "You're already signed in at 7:42 AM", not an error.
- An expired or tampered code shows a clear message: "This code has expired, scan the screen again."

### Stopping shared QR photos

Sharing a photo of the code must not let someone sign in from elsewhere:
- The code changes every 10 seconds, with about 5 seconds of grace.
- **Geofence**: the phone sends its location with the scan and the server accepts it only within a set radius of the church, allowing for the phone's reported accuracy. The location is checked and not stored.
- If location is refused, unavailable or outside the radius, the worker is sent to an usher.

Location can be faked by a determined person, so this is a strong deterrent, not proof of presence.

## Fallback: the usher signs the worker in

For workers who can't scan (no phone, dead battery, camera problems):
1. The worker tells the usher their **Worker ID** (for example COD-0214) or **full name**.
2. The usher searches, taps the person, and confirms.
3. The attendance is recorded with `method = usher` and `recorded_by = usher's user id`, using the server's time.
4. People already signed in are marked as such and can't be signed in twice.

## Absence, excuses and follow-up

- After a service closes, every active worker with no attendance is **absent** for that service.
- A worker who misses any service on a Sunday counts as absent for that Sunday. Yearly attendance is out of the 52 or 53 Sundays in the year.
- Workers can send an **excuse** before a service (reason, for example "travelling"). The HOD of their department or an admin approves or declines it. An absence with an approved excuse shows as **excused**. Nobody decides their own excuse.
- **Needs follow-up**: workers absent 3 or more Sundays in a row without an approved excuse. An approved excuse ends the run. The HOD of their department and admins can call or WhatsApp them from the app and mark them as contacted.

## Backoffice (HOD and head pastor)

- **Overview** (pastor): pick a service; totals for present / late / absent / usher-assisted; departments ranked by attendance; tap a department to see its workers; the follow-up list; an 8-week trend.
- **Department view** (HOD, or the pastor drilling in): workers in that department for the chosen service, absent first, filters for All / On time / Late / Absent, a call button on absent workers.
- **Manage**: services and their QR display, departments and HODs, workers (add, edit, deactivate, assign department and role), excuses, reports (CSV export).

## Worker side

- **Sign in**: phone number then a 6-digit SMS code, or Google. Google works only when its email is on an existing worker's record.
- **Home**: today's service and sign-in status, the Scan button, this month's attendance, on-time rate, next service, "Send excuse".
- **Scan**, then **Recognised**.
- **My record**: attended / late / excused counts and the recent services list.

## Platforms

1. **Two web apps** (now): the **Workers Portal** for workers and ushers, and the **Backoffice** for HODs, admins and the head pastor. Each has its own address. Phone-first and responsive; no offline mode.
2. **Mobile app** (on hold, Expo). Same screens and the same API, with a bottom tab bar, push reminders (for example 7:00 AM every Sunday), biometric sign-in, a torch on the scanner and a haptic buzz when a code is read.
3. **Desktop**: the entrance QR display and a wide dashboard for the pastor's office.

## Data protection

Phone numbers and attendance are personal data. Collect only what's needed, restrict access by role, and get church leadership to approve how the data is used (Nigeria Data Protection Act).

## Out of scope for the first release

Offline mode, biometrics hardware at the door, payroll or rewards, photos, the mobile app, more than one parish in one deployment.
