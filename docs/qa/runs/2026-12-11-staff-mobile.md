# Staff screens (mobile) test runs — 2026-12-11

## Run 1: QA round 3 re-test

- **Build:** `fix/qa-round-3@4ecc679` (round 3 fixes, not merged yet; Metro on 9005 and the API on 9001 from this
  worktree, migration 0074 applied)
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4. A second simulator was running another re-test at the
  same time.
- **Who:** `qa-staff-mobile` agent, 2026-12-11 between 4:20 and 5:50 am device time

Accounts: the fixture staff, trainer and owner (owner through the API only), and the fixture member for one socket
message and one manual check-in. Test data: seven throwaway members registered through the owner API
(`qa+smexp`, `qa+smold`, `qa+smsus` and `qa+smpage1` to `qa+smpage4`, all at example.com) to get past one page of
30 and to have an expiring, an expired (set in the local database) and a suspendable member; a second chat channel
"QA Chips staff" for the chip check; one "QA r3 edit" announcement for the API edit checks. No scenario was reset.

The disk filled up twice during the run (Maestro debug output). The first time, old Maestro output from
2026-12-10 and this area's old `.qa-output` were deleted to continue. The second time, the local Docker daemon and
the API on 9001 stopped (the API's database is in Docker) and did not come back, so the owner app checks, the
trainer's Chat and Badges screens and the clean-up couldn't be done. See "Left to clean up" below.

### Flows

Flow fixes for labels changed by BUG-0087: in 02 each member row is one element, so the row is matched with
`.*Dev Member, MBR-DEV001.*`; in 03 the Out button's label starts with an icon glyph, so it's matched with `.*Out`.
The 03 header comment no longer says fixture ids are refused (BUG-0093 is fixed).

| Flow | Result |
|------|--------|
| 01-dashboard-and-tools | pass |
| 02-find-member | pass (after the row selector fix; failed once on the old `Dev Member` selector) |
| 03-manual-check-in | pass (after the Out selector fix; failed once on `Out`) |
| 04-post-announcement | pass |

All four passed together in 2 min 31 s.

### Checks

| Check | Result |
|-------|--------|
| BUG-0081: staff dashboard tiles use API totals (33 total, 1 expiring in 7 days, 1 expired) | pass |
| BUG-0081: Expiring tile opens Members on the Expiring chip; chips All 33 / Active 32 / Expiring 1 / Expired 1 | pass |
| BUG-0081: Members pages 30 at a time (page 2 loads on scroll) | pass |
| BUG-0081: search by membership number, name and email on the server | pass |
| BUG-0081: trainer sees 33 total, no Expiring tile or chip, name search; API refuses `expiringWithinDays` (403) | pass |
| BUG-0081: owner counts and expiring filter | pass (API only; the API went down before the app check) |
| BUG-0081: manual check-in search and Award badge search find members beyond the first page | pass |
| BUG-0082: renew a member with no plan: plan picker, "Choose a plan for this renewal", renewal saved | pass |
| BUG-0082: plan no longer offered | not tested (would mean deactivating the fixture plan) |
| BUG-0083: trainer deep links to Plans, Renewals and AI assistant: "Not available for your role", Go to dashboard | pass |
| BUG-0083: trainer Badges and Community chat | not tested (the trainer has these permissions; the API went down while opening them) |
| BUG-0084: staff-only account on `gymSaasMobile://chat` opens the staff Community chat | pass |
| BUG-0084: member-only links (`://membership`, `://train`) go to the staff dashboard | pass from More; from the Announce tab the link is ignored (no dead end, noted) |
| BUG-0085: both staff chat chips readable | pass (with a second channel) |
| BUG-0086: Reactivate an expired member: plain message, stays Expired | pass (twice) |
| BUG-0086: suspend, then reactivate a member whose expiry is ahead | pass |
| BUG-0087: More rows, Sign out, tiles, member actions, Check in, sheet Close, Back buttons labelled | pass (hierarchy) |
| BUG-0087: other glyph labels (Out, sheet tabs, rows, New, checkboxes) | fail (BUG-0100, new) |
| BUG-0088: Dashboard title drawn in full | pass (staff and trainer) |
| BUG-0089: renewal history reads "₱1,500.00 · Cash" | pass |
| BUG-0091: app refuses a past expiry and an expiry before the publish time, in plain words | pass |
| BUG-0091: API create and edit refuse both with 422 `ANNOUNCEMENT_EXPIRY_IN_PAST` / `_BEFORE_PUBLISH` | pass (edit through the API; the app has no edit) |
| BUG-0092: More shows the email and "Gym, Dev Gym", also after relaunches | pass (staff and trainer) |
| BUG-0093: staff manual check-in of the fixture member, then Out | pass |
| BUG-0094: member joins General over the socket, sends a "QA " message (broadcast received), deletes it | pass |
| Award badge sheet while searching | fail (BUG-0098, new) |
| Members search keyboard | fail (BUG-0099, new) |
| QR scan with the camera, push notifications, haptics | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0098 | medium | Award badge sheet sits behind the keyboard while searching for a member |
| BUG-0099 | low | Staff Members: the search keyboard can only be closed with the Search key, and it hides the tab bar |
| BUG-0100 | low | Staff screens: VoiceOver still reads icon glyphs on Out, the check-in sheet tabs, member and badge rows, New and checkboxes |

Re-tested and set to fixed: BUG-0081, 0082, 0083, 0084, 0085, 0086, 0087, 0088, 0089, 0091, 0092, 0093, 0094.

### Left to clean up

Docker and the API stopped before clean-up, so these are still in the local database:

- Seven throwaway members `qa+smexp`, `qa+smold`, `qa+smsus`, `qa+smpage1` to `qa+smpage4` (at example.com);
  `qa+smexp` has one renewal. Delete them through the owner API (`DELETE /gyms/:gymId/members/:id`).
- Chat channel "QA Chips staff": archive it, then purge it from the database.
- A soft-deleted "QA r3 socket check …" message in General: purge it.
- Announcement "QA r3 edit" is **published** (expires in 5 days, so members can see it): archive it, then purge it
  and the two archived "QA Flow staff notice" rows.
- The fixture member is checked out. The simulator is signed in as the trainer (it started signed in as the member).

### Notes

- With the keyboard up, a staff tab tap lands on the keyboard; ad-hoc flows press Enter first.
- The announcement form's number and date fields sit under the keyboard; press Enter before tapping Publish now.

## Run 2: UX round check and BUG-0100 re-test

- **Build:** `ux/round-1@4185c1b` (UX round, not merged yet; Metro on 9005 from this worktree, API on 9001)
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4, with a second QA agent on the other simulator
- **Who:** `qa-staff-mobile` agent, 2026-12-11 between 8:55 and 9:35 am device time

Accounts: the fixture staff and owner, and the fixture member (checked in by staff for the Out button, checked out
at the end). Throwaway "QA Desk Member" came from flow 03's script and was removed by it. Seven archived
"QA Flow staff notice" announcements were purged from the local database at the end. The staff app has no light
mode (it uses the static dark palette), so screens were checked in dark mode and at extra-extra-large text.

### Flows

Flow change for a label changed by BUG-0100: in 04 the card's Archive button is now labelled just "Archive", so two
elements match when the confirm dialog is open. `below: "Archive announcement"` (and `rightOf: "Cancel"`) tapped
without reaching the iOS 26 alert button; the confirm tap is now `text: "Archive", index: 1`.

| Flow | Result |
|------|--------|
| 01-dashboard-and-tools | pass |
| 02-find-member | pass |
| 03-manual-check-in | pass |
| 04-post-announcement | pass after the selector fix (failed 4 times on the old selector; the app archives fine) |

All four passed together in 2 min 42 s after the fix.

### Checks

| Check | Result |
|-------|--------|
| BUG-0100: Out, check-in sheet tabs and rows, member rows, search field, badge rows, New, checkboxes, empty state | pass (hierarchy) |
| More: "Signed in to" section | pass |
| Owner dashboard: check-ins trend Y axis in whole-number steps (0–25 by 5), 7d and 30d | pass |
| Trend chart empty state | not tested (the gym has check-ins in the last 7 and 30 days) |
| Staff role: no trend chart on the dashboard (no reports permission) | pass |
| Tab headers consistent (large title, count below, action right) | pass |
| Announce filter chips with 5+ announcements | fail (BUG-0114) |
| XXL text after a relaunch: Dashboard, Check-ins, Members, More, owner chart | pass |
| XXL text: Announce title | fail (BUG-0115) |

### Bug verdicts

| Id | Verdict |
|----|---------|
| BUG-0100 | fixed (in the PR) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0114 | low | Staff Announce: with five or more announcements the status filter chips are squeezed and their labels cut in half |
| BUG-0115 | low | Staff Announce at large text sizes: the 'Announcements' title breaks mid-word beside the New button |

### Notes

- A dev "Open debugger to view warnings" LogBox banner appeared once on the dashboard; not an app bug.
