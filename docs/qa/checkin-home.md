# Check-in, presence and Home — test catalogue

The member's Check in tab (slide to check in, hold to check out, the QR), staff check-ins as the member sees them,
Who's here and presence visibility, the Home dashboard (greeting and cards), the Membership screen, and how expired
or suspended memberships behave. Specs: `docs/00-product/core-flows.md` §7, §8, §9 and §13,
`docs/02-domains/check-ins.md`, and `docs/00-product/member-features.md` Features 3 and 4.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/checkin-home/`, **explore** means
exploratory testing by `qa-checkin-home` (in the app, or against the API where noted), and **phone** means a manual
check on a real device.

Latest results are from `qa/rc-2026-12-23@f0eaf9e` (release-candidate regression on 2026-12-23, Run 1 in
`runs/2026-12-23-checkin-home.md`); rows marked *(12-11)* weren't re-tested and keep their 2026-12-11 result.

## Check-in

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-C01 | Check in tab shows "Not checked in", the here-now count and Slide to check in | flow 01 | pass |
| CH-C02 | Show my QR opens the member's QR with their membership number; Done closes it | flow 01 | pass |
| CH-C03 | A tap on the slider only nudges it; a full slide checks in | flow 02 | pass |
| CH-C04 | Checked-in card: time, elapsed timer, streak, Hold to check out, tab label "checked in now" | flow 02 | pass |
| CH-C05 | Hold to check out returns to "Not checked in" | flow 02 | pass |
| CH-C06 | Staff scan the member's QR; the Check in tab shows the member checked in | flow 03 | pass |
| CH-C07 | Staff check the member out; the Check in tab shows "Not checked in" when opened | flow 03 | pass |
| CH-C08 | Only one active check-in: a second self, staff QR or staff manual check-in is refused (409) | explore (API) | pass |
| CH-C09 | Five check-ins sent at once create one check-in | explore (API) | pass (1 × 201, 4 × 409) |
| CH-C10 | A check-in made by staff while the Check in screen is open | explore | pass (staff check-in sent while the tab was open, then a slide: the checked-in card and Here now 1 show) |
| CH-C11 | Here now on the checked-in card counts the member | explore | pass |
| CH-C12 | Unknown QR token, another gym's member's QR, and a member using another gym's id are refused | explore (API) | pass (404 MEMBER_NOT_FOUND, 404, 403 GYM_ACCESS_DENIED) |
| CH-C13 | A member can't use staff methods, list active check-ins or check out someone else | explore (API) | pass (403) |
| CH-C14 | Slide and hold controls have labels and hints for VoiceOver | explore | pass (hierarchy, not VoiceOver itself) |
| CH-C15 | Decorative icons on Check in are hidden from VoiceOver | explore | pass *(12-11)* |
| CH-C16 | Recent visits: durations and auto check-outs read clearly | explore | pass *(12-11)* |
| CH-C17 | QR refresh or expiry | explore | not tested (the QR token is fixed per member; nothing in the spec says it should rotate) |
| CH-C18 | Scanning a real QR with a camera; haptics on check-in | phone | not tested (simulator) |
| CH-C19 | Membership ending today: check-in allowed (expiry_date >= today) | explore (API) | pass (201) |
| CH-C20 | Bad input: empty or missing QR token, unknown method; checking out twice | explore (API) | pass (403 MISSING_QR_TOKEN, 400 VALIDATION_FAILED, 409 ALREADY_CHECKED_OUT) |

## Membership states (§13)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-M01 | Expired member: self and staff check-in refused with MEMBERSHIP_EXPIRED | explore (API) | pass |
| CH-M02 | Suspended member: staff check-in refused (MEMBER_NOT_ACTIVE); sign-in refused (MEMBERSHIP_SUSPENDED) | explore (API) | pass |
| CH-M03 | Expired member: Check in shows "Can't check in · Your membership has ended" and View membership | explore | pass (with and without a plan) |
| CH-M04 | Member suspended while signed in: sliding shows "Your membership isn't active" | explore | pass |
| CH-M05 | Expired member: Home opens and shows the Expired membership card | explore | pass (BUG-0046 fixed: the Expired card shows with and without a plan) |
| CH-M06 | Active member with no plan and 7 days or less left: Home opens | explore | pass (BUG-0046 fixed; "Days left 3") |
| CH-M07 | Expired member: chat blocked | explore (API) | not tested (chat data belonged to another agent this run; pass *(12-11)*) |
| CH-M08 | Expired member: AI blocked | explore (API) | pass for status EXPIRED (403 MEMBERSHIP_NOT_ACTIVE); see CH-M10 |
| CH-M09 | Not-yet-started membership | explore | not tested (memberships have no start date; nothing to set up) |
| CH-M10 | End date passed but status still ACTIVE (every day until the 01:00 UTC expiry job): Home, Check in, Membership and AI agree it has expired | explore | fail (BUG-0195: Home says Active · Days left 0 and AI answers; check-in refused correctly) |
| CH-M11 | Suspended member: Home shows the Suspended card after a relaunch | explore | pass |

## Presence (Who's here)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-P01 | A hidden member counts but isn't named ("1 member is here privately") | flow 04 | pass |
| CH-P02 | Show me in this list on lists the member by name; off hides them again (app and API) | flow 04 | pass |
| CH-P03 | Another member who hides presence isn't listed to members; staff still see them | explore (API) | pass (throwaway member; the public list has no email or QR token) |
| CH-P04 | The count at the top of Who's here is readable | explore | pass (0) |
| CH-P05 | Back button and switch label | explore | pass (BUG-0069 fixed: the back button reads "Back") |

## Home

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-H01 | Home loads with the greeting, the member's name, Today, AI coach and Who's here | flow 01 | pass |
| CH-H02 | Greeting by time of day (morning, afternoon, evening, after 9 pm) | explore | pass for evening (6:40–7:25 pm); others not re-tested *(12-11)* |
| CH-H03 | Checked-in row on Home after checking in; tapping it opens Check in | flow 02, 03 | pass |
| CH-H04 | Home after staff check the member out: tab switch, and back from the background | explore | pass (after a staff check-out Home shows no checked-in row) |
| CH-H05 | Pull to refresh on Home picks up a staff check-in | explore | pass *(12-11)* |
| CH-H06 | Today card's numbers match Nutrition | explore | pass (2,310 kcal left on both) |
| CH-H07 | Weight card shows weight, goal and weigh-in prompt | explore | pass (84 kg, goal 76 kg, weigh-in due) |
| CH-H08 | AI coach row opens the AI coach | explore | pass *(12-11)* |
| CH-H09 | Membership card on Home only when it needs attention (7 days or less, or not active) | explore | pass (3 days left with and without a plan; expired, suspended); wrong for a past date with status ACTIVE (BUG-0195) |
| CH-H10 | Each card's loading and error state, and a slow API | explore | not tested (the API is shared with other runs and can't be slowed or stopped) |
| CH-H11 | Attendance reminder push | phone | not tested (simulator) |
| CH-H12 | Today card's macro bars (Carbs especially) visible in dark and light mode, on Home and Nutrition | explore | pass (dark and light) |
| CH-H13 | Status bar readable in light mode | explore | pass (BUG-0097 fixed) |

## UX round (2026-12-11)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-U01 | Home order: greeting → Today → This week → weigh-in → AI coach → Who's here; 16 pt side padding | explore | pass |
| CH-U02 | Flow 04 still reaches Who's here after the reorder | flow 04 | pass |
| CH-U03 | Dock: labels on all five tabs, qr-code icon on Check in, labels without glyphs | explore | pass |
| CH-U04 | Home, Check in, Who's here, Membership in light mode | explore | pass (BUG-0109 fixed: the switch's off state shows in light mode) |
| CH-U05 | Same screens at XXL text after a relaunch | explore | pass at AX5 for Home, Check in, the QR sheet, Who's here and Membership (BUG-0119, BUG-0120 fixed); Me fails (CH-U07) |
| CH-U06 | Text size changed while the app is open | explore | not re-tested (BUG-0110 and BUG-0128 marked fixed; this run relaunched after each size change) |
| CH-U07 | Me at AX5 (Badges strip, Membership and Fitness profile cards) | explore | fail (BUG-0196) |
| CH-U08 | Tab bar labels at AX5 | explore | pass (BUG-0130 fixed) |
| CH-U09 | Light mode: Who's here, QR sheet and Membership | explore | pass |

## Membership screen

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CH-S01 | Plan, number, expiry date and days left | explore | pass |
| CH-S02 | Expired: "Expired N days ago" and the renew-at-the-desk note | explore | pass ("Expired 5 days ago", "Expired 1 day ago") |
| CH-S03 | Renewal history amounts and methods | explore | pass |
| CH-S04 | Back button reads the previous screen | explore | pass ("Back") |
