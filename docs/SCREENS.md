# Screens

Designs are in `docs/design/` as 2× PNGs (phone screens are 390 × 844 at 1×). Match them closely.
Open the image with your file-reading tool before building each screen.

## Design tokens

| Token | Value | Use |
|---|---|---|
| Navy | `#13224A` | Headers, primary text, dark cards, Done buttons |
| Gold | `#E3A93B` | Primary action buttons (with navy text), active filter, highlights |
| Page | `#F6F4EF` | App background |
| Card | `#FFFFFF`, border `#E6E2D8`, radius 16 | Cards and list rows |
| Muted text | `#5B6478` | Labels and secondary text |
| On time | text `#1E6B45` on `#E3F3EA` | Status chip |
| Late | text `#7A4F00` on `#FBF0D9` | Status chip |
| Absent | text `#8F1D12` on `#F7D9D4` | Status chip |
| Excused | text `#3A4566` on `#EEF0F6` | Status chip |

Fonts: **Space Grotesk** (700) for headings and big numbers; **Inter** (400/500/600) for everything else.
Buttons are 52 px tall, radius 14. Touch targets at least 44 px. No emoji; stroke icons (Tabler or Lucide).

## Web app (phone browser): `docs/design/Web app/`

| File | Screen | Notes |
|---|---|---|
| 01 Sign in.png | Sign in | Phone (+234) and 6-digit SMS code; "Get the app" prompt |
| 02 Worker home.png | Worker home | Top bar with menu; today's service card with Scan button; stats; next duty; send excuse |
| 03 Scan.png | Scan | Camera view with gold corners; "allow camera access" hint; usher fallback link |
| 04 Recognised.png | Recognised | Tick, worker card (name, dept, Worker ID), time, status, last 8 Sundays |
| 05 My record.png | My record | Period toggle, counts, recent services list, send excuse |
| 06 Head pastor overview.png | Pastor overview | Service picker, 4 totals, departments ranked with bars |
| 07 HOD department view.png | HOD department view | Filter chips (All / On time / Late / Absent), absent first, call buttons |
| 08 Usher sign-in by ID or name.png | Usher sign-in | Search by Worker ID or name, pick, confirm; already-signed-in shown |

### Which app

Portal: 01 to 05 and 08. Backoffice: 06, 07 and both Desktop screens, plus its own Sign in and the sign-up approvals page.

### Changes from the designs

- **Sign in** also has "Continue with Google" and a "New worker? Sign up" link; the "Get app" card is dropped while the mobile app is on hold.
- **Sign up** and **Waiting for approval** have no PNG: they follow the Sign in screen's style.
- **Scan**: "Simulate a scan" appears in development only. It also asks for location, for the geofence.
- **Worker home** shows "Next service" instead of "Your next duty", because there's no duty rota.
- **My record**: "This year" counts Sundays attended out of all the Sundays in the year; "3 months" counts services.
- **Overview** is one responsive page for 06 and Desktop 02. HODs get the same page for their own department, once leader roles are switched on.
- Follow-ups, Excuses, Workers, Departments and Reports have no PNG: they follow the same style. The menu is a sidebar on wide screens. There is no parish switcher.
- Avatars are initials only. There are no photos.
- Department names in the designs are samples; the real list is in `PRODUCT_SPEC.md`.

## Mobile app (Expo, on hold): `docs/design/Mobile app/`

The same eight screens. Differences: bottom tab bar (workers: Home, Scan, My record, Profile; leaders: Overview, Workers, Sign in, More), larger titles, fingerprint / Face ID option on sign-in, Sunday reminder card, torch button on the scanner, "your phone will buzz" hint.

## Desktop: `docs/design/Desktop/`

| File | Screen | Notes |
|---|---|---|
| 01 Entrance check-in display.png | Entrance display (`/display`) | Rotating QR with countdown, live counts, "just signed in" feed, usher hint |
| 02 Backoffice - desktop dashboard.png | Desktop dashboard | Sidebar with parish switcher, totals, department table, follow-up list, 8-week trend |

The names and numbers in the designs are sample data.
