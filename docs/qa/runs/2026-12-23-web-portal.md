# Web portal test runs — 2026-12-23

## Run 1: re-test of BUG-0200 and the staff side of BUG-0198

- **Build:** `fix/expired-member-access@7036a48e`. The API was built from this commit and started with `TZ=UTC`, as in
  production, on 9051, against the database `gym_saas_expired`. The portal was a production build (`next build`) against
  that API and ran on 9052. The admin console was not started. Both servers were stopped at the end.
- **When:** 22:55 to 23:15 Manila (14:55 to 15:15 UTC).
- **Browser and widths:** Chromium (Playwright 1.65.2), 1440 x 900, plus 390 x 844 for the phone card.
- **Who:** `qa-web-portal` agent.
- **Roles:** owner (`manager@devgym.com`) and staff (`staff@devgym.com`) in the portal and the API. The trainer was
  used through the API only.
- **Method:** Playwright scripts and API calls in `.qa-output/web/ea/`, run through `db/qa/with-fixture-env.sh`.
  Member states and the gym's time zone were set directly in `gym_saas_expired`. Each check ran twice unless noted.
- **Gym ahead of UTC:** running before 08:00 Manila wasn't possible (the run was in the Manila evening). Instead, the
  gym's time zone was set to `Pacific/Kiritimati` (UTC+14) for part of the run, so the gym's date (Dec 24) was a day
  ahead of the server's UTC date (Dec 23). This is the same skew as the window between 00:00 and 08:00 Manila.
  Afterwards the zone was set back to `Asia/Manila`.
- **Fixtures:** member01 (`MBR-DEVT01`) was stored EXPIRED with expiry 2026-12-20. member02 (`MBR-DEVT02`, "Bea Test")
  was ACTIVE with expiry 2026-12-22, as a previous session left them. The staff fixture's sign-in was refused in this
  database: its password hash differed from the seed's. It was set back to the seeded hash, without reading any
  password.
- **Test data:** four throwaway members were registered through the API, `qa+ea-active`, `qa+ea-expired`,
  `qa+ea-lapsed` and `qa+ea-today@example.com` ("QA EA …"). The run added check-ins, three renewals and four weigh-ins
  for them. The owner removed all four with `DELETE /members/:id` (200 each). No `qa+ea-%` user, member, renewal,
  check-in or weight log is left.
- **The expiry job** ran at 15:05 UTC and flipped member02 to EXPIRED, as designed. At the end member02 was set back
  to ACTIVE with expiry 2026-12-22, its state at the start. The next run (16:05 UTC) will flip it again.
- **Smoke suite:** not run (no regression pass was asked for). **AI:** none.

### BUG-0200: Members list, filters, check-in dialog and Renewals Due

Case A is the gym in Manila with member02 ACTIVE and expiry yesterday. Case B is the gym ahead of UTC with a QA member
ACTIVE and expiry on the server's date (Dec 23).

| Check | Result |
|-------|--------|
| `GET /members`: the row's `status` is `EXPIRED`; `status=ACTIVE` leaves the member out, `status=EXPIRED` includes them; totals and pages are right | pass. A: ACTIVE 24, EXPIRED 2, all 26. B: 27, 3, 30. ACTIVE `limit=20&page=2` gives 2 pages; EXPIRED `limit=1&page=2` is member02 |
| Members list row says Expired | pass (A and B, 2 of 2 each) |
| Active filter (segmented control) leaves the member out; count and pages right | pass. A: "24 matching", one page. B: "27 matching", "1–25 of 27", page 2 "26–27 of 27" (2 rows) |
| Expired filter includes the member | pass. A: "2 matching". B: "3 matching" |
| Filter clicks Active → Expired → Active → All → Expired apply each time; past the last page goes back to the list | pass (2 of 2) |
| Check in member dialog (staff): pill says Expired; picking the member refuses it | pass (A and B, 2 of 2 each): "Cannot check in: member status is expired"; API `POST /checkins` answers 403 `MEMBERSHIP_EXPIRED` |
| Renewals Due lists the member as expired | pass. A: "Expired yesterday · Dec 22, 2026". B: "Expired yesterday · Dec 23, 2026" (the gym's today is Dec 24). `renewals-due?range=EXPIRED` rows say `EXPIRED` |
| Member page: Expired, Renew only (no Check in) | pass (A and B) |
| Dashboard "already expired" counts them | pass: "2 already expired" (A), "3 already expired" (B) |
| Top-bar search (⌘K) finds the member | pass |
| Trainer `GET /members?status=EXPIRED`: names and status only; expiry filter and Renewals Due refused | pass (403 `PERMISSION_DENIED` for `expiringWithinDays` and `renewals-due`) |

### BUG-0198, staff side

| Check | Result |
|-------|--------|
| Staff check in an active member from Check in member, then check them out from In the gym now | pass ("checked in." and "checked out." toasts; nobody left in the gym) |
| Staff renew an active member from the member page | pass: expiry 2027-01-02 → 2027-02-01, listed in Renewals History, still Active |
| Weigh-in for a member as staff and owner (`POST /members/:id/weight-logs`; the portal has no weigh-in screen) | pass: 201 for an active member. 201 also for an expired one, as core-flows §13 says staff abilities are not affected. Staff profile edit 200 |
| Staff renew a stored-EXPIRED member in the portal; Active everywhere afterwards | pass: 2026-12-18 → 2027-01-22 (today + 30). The member page shows Active with Check in. The list row says Active, and the Active filter includes the member while Expired doesn't. Renewals Due no longer lists them; Renewals History does. The dialog pill says Active, and check-in and check-out work |
| Owner renews an ACTIVE-but-past-expiry member in the portal; Active everywhere afterwards | pass: 2026-12-22 → 2027-01-22. The same surfaces as above, and check-in and check-out work |
| Staff check out a member whose membership lapsed during the visit (check-in while valid, expiry moved to yesterday) | pass (1 run) |

### Exploration: Members, Check-ins, Renewals

| Check | Result |
|-------|--------|
| A membership on its last day (expiry today, Manila) is Active everywhere: list, filters, member page, dialog, Renewals Due "Ends today" | pass at 1440 px |
| The same member at 390 px: the phone card | fail (BUG-0209): "Active" pill with "Monthly Plan · Expired Dec 23, 2026" (2 of 2, owner and staff). Predates this branch |
| Dashboard "Members" total | pass: matches `meta.total`. A lower number caught once was the count-up animation |
| The hourly expiry job at 15:05 UTC flips ACTIVE rows past the gym's date and leaves an expiry-today row ACTIVE | pass (one row changed) |

### Bugs

- New: **BUG-0209** (low): Members list at phone width says "Expired <date>" on a membership's last day, next to a
  green Active pill.
- BUG-0200: pass on this branch. The board entry has a re-test note; its status stays open until the merge.
