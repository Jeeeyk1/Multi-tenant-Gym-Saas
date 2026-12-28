# Staff screens (mobile) — test catalogue

The staff side of the mobile app for the owner, staff and trainer roles: the staff dashboard, Members and member
detail, Check-ins (manual and QR), Announcements, Renewals, Plans, Badges, the leaderboard review queue, the AI
assistant, staff chat, and what each role can reach. Specs: `docs/00-product/core-flows.md` §5, §8 and §10,
`docs/02-domains/staff-and-rbac.md`, and `apps/mobile/README.md`.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/staff-mobile/`, **explore** means
exploratory testing by `qa-staff-mobile` (in the app, or against the API where noted), and **phone** means a
manual check on a real device.

The four flows passed again on `fix/app-session-end@73fda938` (2026-12-28, `runs/2026-12-28-session-end.md`), which
also re-tested BUG-0241 to BUG-0244 in the text-size section and BUG-0240 in the session-end section. Before that,
`fix/staff-ax5@ca506d5c` (2026-12-28, `runs/2026-12-28-staff-ax5.md`) re-tested the text-size section and added
the session-end section.
Latest results are from `integ/beta-round@fb48ea3` (BUG-0098 and BUG-0099 re-test and the keyboard section on
2026-12-22, `runs/2026-12-22-staff-mobile.md`) for the flow rows, SM-B02, SM-E03 and the keyboard section; the UX
round section is from `ux/round-1@4185c1b` (2026-12-11 Run 2), and rows not re-tested keep their 2026-12-11 Run 1
(`fix/qa-round-3@4ecc679`) or 2026-12-10 result.

## Dashboard and More

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-A01 | Staff sign in and land on the dashboard: greeting, role pill, four tiles, Check in a member, Currently active | flow 01 | pass |
| SM-A02 | Total members, Expiring soon and Expired count the gym's members | flow 01, explore | pass (33 total, 1 expiring, 1 expired; owner through the API only) |
| SM-A03 | Active right now and Currently active list the open check-ins; Out checks a member out | explore | pass |
| SM-A04 | Owner sees the check-ins trend; trainer sees PRs to review instead of Expiring soon | explore | pass |
| SM-A05 | More lists the role's tools (staff: Renewals, Chat, Badges, Plans, Leaderboard, AI assistant) and Sign out | flow 01 | pass |
| SM-A06 | More profile card: name, email and roles | explore | pass (email and gym name, also after a relaunch) |
| SM-A07 | Header titles are drawn in full | explore | pass |
| SM-A08 | Icons hidden from VoiceOver; back and close buttons labelled | explore | pass for BUG-0087's list; fail for the rest (BUG-0100, hierarchy only) |

## Members

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-B01 | Members lists the gym's members with the total | flow 02 | pass (pages 30 at a time) |
| SM-B02 | Search by name, email and membership number; the trainer matches names only | flow 02, explore | pass (on the server); the keyboard closes on scroll and on a header tap (BUG-0099 fixed) |
| SM-B03 | Filters (All, Active, Expiring, Expired) and the dashboard tiles opening them | explore | pass |
| SM-B04 | Member detail: status, expiry, joined, plan, actions and renewal history | flow 02, explore | pass |
| SM-B05 | Renewal history amounts and methods | explore | pass ("₱1,500.00 · Cash") |
| SM-B06 | Renew a member with a plan: expiry moves one plan period on, history and Renewals list it | explore | pass (Jan 5 → Feb 4, 2027) |
| SM-B07 | Renew a member with no plan (plan picker, plain errors) | explore | pass |
| SM-B08 | Suspend an active member (with a confirmation), then Reactivate | explore | pass |
| SM-B09 | Reactivate an expired member is refused in plain words and stays Expired | explore | pass |
| SM-B10 | Trainer's member detail shows name, badges and status only, with the "only visible to the owner and front desk" note | explore | pass |

## Check-ins

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-C01 | Manual check-in by search: the member appears in the active list and on the dashboard; Out checks them out | flow 03 | pass |
| SM-C02 | Check-ins tab lists open check-ins with number, time in and elapsed time; Out removes the row | explore | pass |
| SM-C03 | Suspended or expired member refused in plain words | explore (API) | pass (403 MEMBER_NOT_ACTIVE / MEMBERSHIP_EXPIRED, which the app maps to "Member is not active" / "Membership has expired") |
| SM-C04 | A member already checked in is refused | explore (API) | pass (409, covered by CH-C08 in checkin-home) |
| SM-C05 | A member id from another gym or unknown | explore (API) | pass (404 MEMBER_NOT_FOUND) |
| SM-C06 | Fixture members can be checked in manually | explore | pass (in the app, then Out) |
| SM-C07 | Check-in history for staff | explore | not tested (the staff app has no history screen; it's on the web) |
| SM-C08 | Scanning a member's QR with the camera; haptics | phone | not tested (simulator) |

## Announcements

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-D01 | Post an announcement (Publish now); it shows under Published with the author | flow 04 | pass |
| SM-D02 | Archive it (with a confirmation); it shows under Archived | flow 04 | pass |
| SM-D03 | Validation: title and content required, publish and expiry date formats | explore | pass (past expiry and expiry before publish refused in plain words) |
| SM-D04 | Trainer reads announcements but has no New or Archive | explore | pass |
| SM-D05 | Editing an announcement with a bad expiry is refused (422) | explore (API) | pass (the app has no edit; editing is on the web) |
| SM-D06 | Scheduled announcements publish at the set time | explore | not tested (needs the background job to run during the session) |

## Plans, renewals, badges and leaderboard

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-E01 | Plans lists the gym's plans with price and period | explore | pass (₱1,500.00, Monthly, 1 month) |
| SM-E02 | Renewals lists the gym's renewals with amount, plan, method, new expiry and who renewed | explore | pass |
| SM-E03 | Award a badge to a member | explore | pass for the sheet (BUG-0098 fixed: stays above the keyboard, first-tap select, closes on the dim area); awarding not tried (fixture members) |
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
| SM-G02 | Trainer can't reach Plans, Renewals or the AI assistant by deep link | explore | pass ("Not available for your role", Go to dashboard) |
| SM-G03 | Staff-only account stays in the staff app on member deep links | explore | pass (/chat → staff chat; member-only links → dashboard, except from the Announce tab) |
| SM-G04 | Trainer's Switch to member view and back | explore | fail (BUG-0090: stuck in member onboarding); switching back not reached |
| SM-G05 | API refuses the trainer plans, renewals and member details | explore (API) | pass (403 PERMISSION_DENIED) |

## UX round (2026-12-11)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-U01 | VoiceOver labels without glyphs: Out, check-in sheet tabs, member and badge rows, New, checkboxes, empty states | explore | pass (BUG-0100 fixed) |
| SM-U02 | More: "Signed in to" section | explore | pass |
| SM-U03 | Owner check-ins trend: whole-number Y axis steps (7d and 30d) | explore | pass |
| SM-U04 | Check-ins trend empty state | explore | not tested (the gym has check-ins) |
| SM-U05 | Consistent tab headers; screens at XXL text after a relaunch | explore | fail (BUG-0115) |
| SM-U06 | Announce filter chips with many announcements | explore | fail (BUG-0114) |

## Keyboard and sheets (2026-12-22)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-K01 | Award badge sheet with the keyboard open: title, field, results and Award badge visible; results scroll | explore | pass (BUG-0098 fixed) |
| SM-K02 | Award badge sheet: one match ('Yumi', 'Wes') sits above the keyboard; first tap selects; Note field keeps Award badge reachable; dim area closes | explore | pass |
| SM-K03 | Members search: header title or count tap closes the keyboard and brings back the tab bar | explore | pass (BUG-0099 fixed) |
| SM-K04 | Members search: scrolling closes the keyboard; a chip and a row work on the first tap with the keyboard open | explore | pass |
| SM-K05 | Check-in sheet Search: sheet above the keyboard, scrolling closes it, a row's check-in button works with it open | explore | pass |
| SM-K06 | Announcement composer: sheet above the keyboard for every field (also with Schedule for later); Publish and Cancel reachable by scrolling | explore | pass |
| SM-K07 | Member detail Renew membership sheet: sheet above the keyboard (text and number pad); Confirm and Cancel reachable | explore | pass |

## Text size (2026-12-24)

Rows from `fix/mobile-rc-round@bef74f44` (2026-12-24, `runs/2026-12-24-mobile-recheck-b2.md`, not merged), except those
marked "663cd1b5" (2026-12-28, final mobile check B, `runs/2026-12-28-mobile-final-b.md`) and "ca506d5c"
(`fix/staff-ax5`, 2026-12-28, `runs/2026-12-28-staff-ax5.md`, not merged).

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-X01 | Tab headers at AX5 (Dashboard, Check-ins, Members, Announcements, More): titles whole and full size | explore | pass (twice) |
| SM-X02 | Staff tab bar at AX5: every label whole, including the selected tab; full names in the hierarchy | explore | pass (BUG-0234 fixed; 663cd1b5, 2026-12-28, 3 of 3 relaunches; labels stay at the fixed 11 pt) |
| SM-X03 | Dashboard stat tiles at AX5: labels whole, badge clear of the icon | explore | pass (BUG-0235 fixed; 663cd1b5, 2026-12-28, 3 of 3: four full-width tiles, "Total members" on one line, "7 days" clear of the icon) |
| SM-X04 | Dashboard, Check-ins, Members and Announcements at the default size look as before (tiles two by two) | explore | pass (663cd1b5, 2026-12-28) |
| SM-X05 | Members list at AX5: names and membership numbers readable | explore | pass (BUG-0238 fixed; ca506d5c, twice: name and number wrap at word boundaries, pill and expiry underneath; trainer: pill only) |
| SM-X06 | Check-ins empty state at AX5: text centred with side margins | explore | pass (BUG-0239 fixed; ca506d5c, twice) |
| SM-X07 | Leaderboard pending count badge at AX5 (Config tab selected) | explore | pass (663cd1b5, 2026-12-28, twice: "1" whole; QA submission inserted in the local DB and deleted) |
| SM-X08 | Check-ins and dashboard Currently active at AX5: full name and number, Out under them and works, initials in the circle; dashboard Out named "Check out <name>" | explore | pass (ca506d5c, twice) |
| SM-X09 | Member detail renewal history at AX5: "renewed by" and the date under the amount | explore | pass (ca506d5c, twice) |
| SM-X10 | Member detail Status card at AX5: dates wrap at word boundaries | explore | pass (BUG-0243 fixed; 73fda938, twice: each pair on its own full-width row, "November 26, 2027" and "December 28, 2026" whole) |
| SM-X11 | Plans at AX5: an inactive plan's meta row wraps inside the card | explore | pass (ca506d5c, twice) |
| SM-X12 | Plans and Renewals at AX5: long names wrap at word boundaries beside the price | explore | pass (BUG-0242 fixed; 73fda938, twice: the name whole, the price under it) |
| SM-X13 | Empty states at AX5, centred with side margins: check-in search, Members filter, Renewals, Plans, Badges, leaderboard queue, Announcements, dashboard card | explore | pass (ca506d5c, twice for most). BUG-0244 (the hint on an empty Plans or Badges list) not tested on 73fda938: DEVGYM's plan and badge are fixture data shared with another session; with items listed the hint keeps its margins at AX5 and the default size |
| SM-X14 | Insights empty state at AX5 fits or scrolls under the header | explore | pass (BUG-0241 fixed; 73fda938, twice: starts under the header, Back and title whole, scrolls to the last suggestion, notice and composer on screen, Back works; no AI request) |
| SM-X15 | The SM-X08 to SM-X14 screens at the default size look as before (pill, expiry and Out on the right, renewal rows two columns, price beside the name, Status card two columns, Insights centred, empty-state text on one line) | explore | pass (73fda938) |
| SM-X16 | Renewals at AX5: the plan and payment line readable | explore | fail (BUG-0246, 73fda938, twice: "QA Inactive Quart…", the payment method hidden) |

## Staff chat

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-H01 | More → Chat opens Community chat with the channel chips and messages | explore | pass |
| SM-H02 | Channel chips readable | explore | pass |
| SM-H03 | Deleting a message as a moderator | explore | not tested (time) |
| SM-H04 | Chat over the socket with the seeded General id: join, send, delete | explore (socket) | pass (BUG-0094) |

## Session end (2026-12-28)

From `fix/staff-ax5@ca506d5c` with the API on develop including PR #122 (`runs/2026-12-28-staff-ax5.md`); SM-S02 and
SM-S06 from `fix/app-session-end@73fda938` (`runs/2026-12-28-session-end.md`). Throwaway
members only, through `db/qa/throwaway-member.ts`; staff and the owner act through the API.

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| SM-S01 | API ends a suspended or removed member's session at once (401 SESSION_ENDED, refresh refused) | explore (API) | pass |
| SM-S02 | Member app on Home or Chat signs out on the next action after a suspension or removal | explore | pass (BUG-0240 fixed; 73fda938: Home pull to refresh and the Chat tab, 2 of 2 each, with "Your session has ended. Sign in again."; details in auth-onboarding AO-T06 to AO-T10) |
| SM-S03 | Member app signs out on relaunch after a suspension or removal; no "Could not load profile", no channels | explore | pass (4 of 4 relaunches) |
| SM-S04 | A reactivated member signs in again | explore | pass (2 of 2) |
| SM-S05 | Staff can suspend and reactivate; removing a member is the owner's | explore (API) | pass (staff DELETE 403 PERMISSION_DENIED) |
| SM-S06 | Member app with a Chat channel open when suspended or removed: signs out on its own, no "Reconnecting" toast | explore | pass (73fda938, 2 of 2 each) |
