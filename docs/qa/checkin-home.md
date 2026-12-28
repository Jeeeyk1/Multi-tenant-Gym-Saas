# Check-in, presence and Home — test catalogue

The member's Check in tab (slide to check in, hold to check out, the QR), staff check-ins as the member sees them,
Who's here and presence visibility, the Home dashboard (greeting and cards), the Membership screen, and how expired
or suspended memberships behave. Specs: `docs/00-product/core-flows.md` §7, §8, §9 and §13,
`docs/02-domains/check-ins.md`, and `docs/00-product/member-features.md` Features 3 and 4.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/checkin-home/`, **explore** means
exploratory testing by `qa-checkin-home` (in the app, or against the API where noted), and **phone** means a manual
check on a real device.

Rows marked "2026-12-24" are from `fix/mobile-rc-round@ae5524aa` (2026-12-24, final AX5 sweep pass on simulator B in `runs/2026-12-24-mobile-ax5-sweep-b.md`, not merged). Rows marked "88c03d0e" are from `fix/mobile-rc-round@88c03d0e` (2026-12-24, re-check of the last mobile fixes on simulator B in `runs/2026-12-24-mobile-recheck-b.md`, not merged). Rows marked "bef74f44" are from `fix/mobile-rc-round@bef74f44` (2026-12-24, second re-check of the last mobile fixes on simulator B in `runs/2026-12-24-mobile-recheck-b2.md`, not merged). Rows marked "663cd1b5" are from `fix/mobile-rc-round@663cd1b5` (2026-12-28, final mobile check B on simulator 001BA59B in `runs/2026-12-28-mobile-final-b.md`, not merged).

Latest results are from `ux/round-1@4185c1b` (UX round check on 2026-12-11, Run 2 in
`runs/2026-12-11-checkin-home.md`) for the flow rows and the UX round section; rows not re-tested keep their
Run 1 (`fix/qa-round-3@4ecc679`) or 2026-12-10 result.

## Check-in

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-C01 | Check in tab shows "Not checked in", the here-now count and Slide to check in | flow 01 | pass (663cd1b5, 2026-12-28) |
| CH-C02 | Show my QR opens the member's QR with their membership number; Done closes it | flow 01 | pass (663cd1b5, 2026-12-28) |
| CH-C03 | A tap on the slider only nudges it; a full slide checks in | flow 02 | pass (663cd1b5, 2026-12-28) |
| CH-C04 | Checked-in card: time, elapsed timer, streak, Hold to check out, tab label "checked in now" | flow 02 | pass (663cd1b5, 2026-12-28) |
| CH-C05 | Hold to check out returns to "Not checked in" | flow 02 | pass (663cd1b5, 2026-12-28) |
| CH-C06 | Staff scan the member's QR; the Check in tab shows the member checked in | flow 03 | pass (663cd1b5, 2026-12-28) |
| CH-C07 | Staff check the member out; the Check in tab shows "Not checked in" when opened | flow 03 | pass (663cd1b5, 2026-12-28) |
| CH-C08 | Only one active check-in: a second self, staff QR or staff manual check-in is refused (409) | explore (API) | pass |
| CH-C09 | Five check-ins sent at once create one check-in | explore (API) | pass (1 × 201, 4 × 409) |
| CH-C10 | A check-in made by staff while the Check in screen is open | explore | pass ("You're already checked in", then Here now 1 and the streak without pull to refresh; twice) |
| CH-C11 | Here now on the checked-in card counts the member | explore | pass (also after a check-in made elsewhere) |
| CH-C12 | Unknown QR token, another gym's member's QR, and a member using another gym's id are refused | explore (API) | pass (404 MEMBER_NOT_FOUND, 404, 403 GYM_ACCESS_DENIED) |
| CH-C13 | A member can't use staff methods, list active check-ins or check out someone else | explore (API) | pass (403) |
| CH-C14 | Slide and hold controls have labels and hints for VoiceOver | explore | pass (hierarchy, not VoiceOver itself) |
| CH-C15 | Decorative icons on Check in are hidden from VoiceOver | explore | pass (hierarchy) |
| CH-C16 | Recent visits: durations and auto check-outs read clearly | explore | pass ("9 h 30 min", "Auto checked out") |
| CH-C17 | QR refresh or expiry | explore | not tested (the QR token is fixed per member; nothing in the spec says it should rotate) |
| CH-C18 | Scanning a real QR with a camera; haptics on check-in | phone | not tested (simulator) |

## Membership states (§13)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-M01 | Expired member: self and staff check-in refused with MEMBERSHIP_EXPIRED | explore (API) | pass |
| CH-M02 | Suspended member: staff check-in refused (MEMBER_NOT_ACTIVE); sign-in refused (MEMBERSHIP_SUSPENDED) | explore (API) | pass |
| CH-M03 | Expired member: Check in shows "Can't check in · Your membership has ended" and View membership | explore | pass (member with a plan) |
| CH-M04 | Member suspended while signed in: sliding shows "Your membership isn't active" | explore | pass |
| CH-M05 | Expired member: Home opens and shows the Expired membership card | explore | fail (BUG-0046: blank screen when the member has no plan; works with a plan) |
| CH-M06 | Active member with no plan and 7 days or less left: Home opens | explore | fail (BUG-0046, same crash) |
| CH-M07 | Expired member: chat blocked | explore (API) | pass (MEMBERSHIP_NOT_ACTIVE) |
| CH-M08 | Expired member: AI blocked | explore (API) | fail (BUG-0065) |
| CH-M09 | Not-yet-started membership | explore | not tested (memberships have no start date; nothing to set up) |

## Presence (Who's here)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-P01 | A hidden member counts but isn't named ("1 member is here privately") | flow 04 | pass (663cd1b5, 2026-12-28) |
| CH-P02 | Show me in this list on lists the member by name; off hides them again (app and API) | flow 04 | pass (663cd1b5, 2026-12-28) |
| CH-P03 | Another member who hides presence isn't listed to members; staff still see them | explore (API) | pass |
| CH-P04 | The count at the top of Who's here is readable | explore | pass (0 and 1) |
| CH-P05 | Back button and switch label | explore | switch label pass; back button shows a bare chevron but VoiceOver still reads "(tabs)" (BUG-0069) |

## Home

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-H01 | Home loads with the greeting, the member's name, Today, AI coach and Who's here | flow 01 | pass (663cd1b5, 2026-12-28) |
| CH-H02 | Greeting by time of day (morning, afternoon, evening, after 9 pm) | explore | pass for evening (7:56 pm), late night ("Still grinding?", spoken "Still grinding, Dev?", 4:35 am) and morning (5:02 am); afternoon not tested (time of day) |
| CH-H03 | Checked-in row on Home after checking in; tapping it opens Check in | flow 02, 03 | pass (663cd1b5, 2026-12-28) |
| CH-H04 | Home after staff check the member out: tab switch, and back from the background | explore | pass (a reopen within the 15 s staleTime doesn't refetch) |
| CH-H05 | Pull to refresh on Home picks up a staff check-in | explore | pass |
| CH-H06 | Today card's numbers match Nutrition | explore | pass (2,310 kcal left on both) |
| CH-H07 | Weight card shows weight, goal and weigh-in prompt | explore | pass |
| CH-H08 | AI coach row opens the AI coach | explore | pass |
| CH-H09 | Membership card on Home only when it needs attention (7 days or less, or not active) | explore | pass with a plan (3 days left in amber); fails without one (BUG-0046) |
| CH-H10 | Each card's loading and error state, and a slow API | explore | not tested (the API is shared with other runs and can't be slowed or stopped) |
| CH-H11 | Attendance reminder push | phone | not tested (simulator) |
| CH-H12 | Today card's macro bars (Carbs especially) visible in dark and light mode, on Home and Nutrition | explore | pass (BUG-0045 fixed) |
| CH-H13 | Status bar readable in light mode | explore | fail (BUG-0097) |

## UX round (2026-12-11)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-U01 | Home order: greeting → Today → This week → weigh-in → AI coach → Who's here; 16 pt side padding | explore | pass |
| CH-U02 | Flow 04 still reaches Who's here after the reorder | flow 04 | pass (663cd1b5, 2026-12-28) |
| CH-U03 | Dock: labels on all five tabs, qr-code icon on Check in, labels without glyphs | explore | pass |
| CH-U04 | Home, Check in, Who's here, Membership in light mode | explore | pass (Who's here switch: BUG-0109) |
| CH-U05 | Same screens at XXL text after a relaunch | explore | pass |
| CH-U06 | Text size changed while the app is open | explore | fail (BUG-0110) |
| CH-U07 | Home, Check in, the QR sheet and Who's here at AX5 (after a relaunch): words whole, actions reachable | explore | pass (ae5524aa, 2026-12-24; "Slide" is the intended short label; the QR's number wraps at its hyphen) |
| CH-U08 | Home at the default size after the AX5 sweep looks as before | explore | pass (bef74f44, 2026-12-24) |
| CH-U09 | Flow 01 at AX5 (after a relaunch): shared sign-in subflow, Home cards scrolled to, Check in tab and QR | flow 01 (at AX5) | pass (663cd1b5, 2026-12-28, twice after the flow change: the scrolls get 25 s and the flow scrolls back to the greeting before tapping the Check in tab; failed 2 of 3 before it, flow only, see the run log) |

## Membership screen

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-S01 | Plan, number, expiry date and days left | explore | pass |
| CH-S02 | Expired: "Expired N days ago" and the renew-at-the-desk note | explore | pass |
| CH-S03 | Renewal history amounts and methods | explore | pass ("₱1,500.00", "Cash") |
| CH-S04 | Back button reads the previous screen | explore | bare chevron pass; VoiceOver label "(tabs)" fail (BUG-0069) |
| CH-S05 | Membership screen at AX5: titles whole, plan, number and expiry under their labels | explore | pass (BUG-0203 fixed; ae5524aa, 2026-12-24, twice) |
