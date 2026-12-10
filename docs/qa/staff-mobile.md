# Staff screens (mobile) — test catalogue

The staff side of the mobile app for the owner, staff and trainer roles: the staff dashboard, Members and member
detail, Check-ins (manual and QR), Announcements, Renewals, Plans, Badges, the leaderboard review queue, the AI
assistant, staff chat, and what each role can reach. Specs: `docs/00-product/core-flows.md` §5, §8 and §10,
`docs/02-domains/staff-and-rbac.md`, and `apps/mobile/README.md`.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/staff-mobile/`, **explore** means
exploratory testing by `qa-staff-mobile` (in the app, or against the API where noted), and **phone** means a
manual check on a real device.

Latest results are from `test/qa-new-areas@4710331` (first run on 2026-12-10, Run 1 in
`runs/2026-12-10-staff-mobile.md`).

## Dashboard and More

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-A01 | Staff sign in and land on the dashboard: greeting, role pill, four tiles, Check in a member, Currently active | flow 01 | pass |
| SM-A02 | Total members, Expiring soon and Expired count the gym's members | flow 01 | fail (BUG-0081) |
| SM-A03 | Active right now and Currently active list the open check-ins; Out checks a member out | explore | pass |
| SM-A04 | Owner sees the check-ins trend; trainer sees PRs to review instead of Expiring soon | explore | pass |
| SM-A05 | More lists the role's tools (staff: Renewals, Chat, Badges, Plans, Leaderboard, AI assistant) and Sign out | flow 01 | pass |
| SM-A06 | More profile card: name, email and roles | explore | fail (BUG-0092: no email) |
| SM-A07 | Header titles are drawn in full | explore | fail (BUG-0088) |
| SM-A08 | Icons hidden from VoiceOver; back and close buttons labelled | explore | fail (BUG-0087, hierarchy only) |

## Members

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-B01 | Members lists the gym's members with the total | flow 02 | fail (BUG-0081: raw "limit must not be greater than 100") |
| SM-B02 | Search by name, email and membership number; the trainer matches names only | flow 02, explore | blocked (BUG-0081) |
| SM-B03 | Filters (All, Active, Expiring, Expired) and the dashboard tiles opening them | explore | blocked (BUG-0081) |
| SM-B04 | Member detail: status, expiry, joined, plan, actions and renewal history | flow 02, explore | pass by deep link; blocked from the list (BUG-0081) |
| SM-B05 | Renewal history amounts and methods | explore | fail (BUG-0089) |
| SM-B06 | Renew a member with a plan: expiry moves one plan period on, history and Renewals list it | explore | pass (Jan 5 → Feb 4, 2027) |
| SM-B07 | Renew a member with no plan | explore | fail (BUG-0082) |
| SM-B08 | Suspend an active member (with a confirmation), then Reactivate | explore | pass |
| SM-B09 | Reactivate an expired member | explore | fail (BUG-0086) |
| SM-B10 | Trainer's member detail shows name, badges and status only, with the "only visible to the owner and front desk" note | explore | pass |

## Check-ins

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-C01 | Manual check-in by search: the member appears in the active list and on the dashboard; Out checks them out | flow 03 | fail (BUG-0081: search lists no members) |
| SM-C02 | Check-ins tab lists open check-ins with number, time in and elapsed time; Out removes the row | explore | pass |
| SM-C03 | Suspended or expired member refused in plain words | explore (API) | pass (403 MEMBER_NOT_ACTIVE / MEMBERSHIP_EXPIRED, which the app maps to "Member is not active" / "Membership has expired") |
| SM-C04 | A member already checked in is refused | explore (API) | pass (409, covered by CH-C08 in checkin-home) |
| SM-C05 | A member id from another gym or unknown | explore (API) | pass (404 MEMBER_NOT_FOUND) |
| SM-C06 | Fixture members can be checked in manually | explore (API) | fail (BUG-0093: seed ids aren't valid UUIDs; real ids work) |
| SM-C07 | Check-in history for staff | explore | not tested (the staff app has no history screen; it's on the web) |
| SM-C08 | Scanning a member's QR with the camera; haptics | phone | not tested (simulator) |

## Announcements

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-D01 | Post an announcement (Publish now); it shows under Published with the author | flow 04 | pass |
| SM-D02 | Archive it (with a confirmation); it shows under Archived | flow 04 | pass |
| SM-D03 | Validation: title and content required, publish and expiry date formats | explore | pass for required fields; fail for a past expiry (BUG-0091) |
| SM-D04 | Trainer reads announcements but has no New or Archive | explore | pass |
| SM-D05 | Editing an announcement | explore | not tested (the app has no edit; editing is on the web) |
| SM-D06 | Scheduled announcements publish at the set time | explore | not tested (needs the background job to run during the session) |

## Plans, renewals, badges and leaderboard

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-E01 | Plans lists the gym's plans with price and period | explore | pass (₱1,500.00, Monthly, 1 month) |
| SM-E02 | Renewals lists the gym's renewals with amount, plan, method, new expiry and who renewed | explore | pass |
| SM-E03 | Award a badge to a member | explore | blocked (BUG-0081: the member picker is empty) |
| SM-E04 | Leaderboard Pending: approve a PR submission | explore | pass |
| SM-E05 | Leaderboard Pending: reject needs a reason; rejecting saves it | explore | pass |
| SM-E06 | Leaderboard Config lists the lifts | explore | pass |
| SM-E07 | Creating plans or badge types | explore | not tested (on the web only, as the screens say) |

## AI assistant

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-F01 | Owner asks a question and gets an answer with the daily count (40 for the owner) | explore | pass ("You have 28 active members", 1 of 40) |
| SM-F02 | Staff asking about revenue is told it's for the owner (15 a day for staff) | explore | pass (1 of 15) |
| SM-F03 | Confirming an action the assistant proposes | explore | not tested (2 AI requests per run) |

## Roles

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-G01 | Trainer: Members and Check-ins tabs; More shows Chat, Badges and Leaderboard only | explore | pass |
| SM-G02 | Trainer can't reach Plans, Renewals or the AI assistant by deep link | explore | fail (BUG-0083; the API refuses every call) |
| SM-G03 | Staff-only account stays in the staff app on member deep links | explore | fail (BUG-0084) |
| SM-G04 | Trainer's Switch to member view and back | explore | fail (BUG-0090: stuck in member onboarding); switching back not reached |
| SM-G05 | API refuses the trainer plans, renewals and member details | explore (API) | pass (403 PERMISSION_DENIED) |

## Staff chat

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-H01 | More → Chat opens Community chat with the channel chips and messages | explore | pass |
| SM-H02 | Channel chips readable | explore | fail (BUG-0085) |
| SM-H03 | Deleting a message as a moderator | explore | not tested (time) |
