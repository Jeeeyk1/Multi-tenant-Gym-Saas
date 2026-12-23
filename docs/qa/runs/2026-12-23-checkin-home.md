# Check-in and Home test runs: 2026-12-23

## Run 1: release-candidate regression

- **Build:** `qa/rc-2026-12-23@f0eaf9e` (develop at f0eaf9e; Metro on 9005 and the API on 9001 from this checkout)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (UDID 85FFD9D4…; the chat/community agent used the other simulator)
- **Who:** `qa-checkin-home` agent, 2026-12-23, 18:30 to 19:30 local time

Credentials came from `db/qa/with-fixture-env.sh`, and throwaway members from `db/qa/throwaway-member.ts`. Every
Maestro command passed `--udid` and ran under a time limit. Screen-reader checks used `maestro hierarchy`, not
VoiceOver. For AX5 the app was signed in at the default size, then the simulator was set to
`accessibility-extra-extra-extra-large` and the app relaunched. Afterwards the size went back to `large` and the
app's theme back to dark.

Changes since the last run (2026-12-11, `ux/round-1@4185c1b`) that touch this area: large-text layout in the Home
cards (Today, This week, weight), the slider's short label and the wrapping status row on Check in, the Who's here
and Me switches (light mode, alignment), `ScreenHeader` (back label, stacking), and `Text`/`TextInput` remounting on
a text size change. Nothing changed in the check-ins API module.

### Scripted flows

| Flow | Result |
|------|--------|
| 01-home-and-qr | pass |
| 02-self-check-in-and-out | pass |
| 03-staff-check-in | pass |
| 04-whos-here-visibility | pass |

4/4 passed on the first run. No flow changes were needed.

### Exploratory checks

| Check | Result |
|-------|--------|
| API: a second self check-in, staff QR or staff manual check-in while checked in is refused | pass (409 ALREADY_CHECKED_IN × 3) |
| API: five self check-ins at once | pass (1 × 201, 4 × 409; one open row) |
| API: checking out twice | pass (409 ALREADY_CHECKED_OUT) |
| API: unknown QR, another gym's member's QR, a member calling another gym's check-in and Who's here | pass (404, 404, 403 GYM_ACCESS_DENIED × 2; no check-in created at the other gym) |
| API: empty or missing QR token, unknown method | pass (403 MISSING_QR_TOKEN, 400 VALIDATION_FAILED) |
| API: a member can't use staff methods, list active check-ins or history, or check out someone else | pass (403 PERMISSION_DENIED) |
| API: membership ending today can check in | pass (201) |
| API: expired (date) refused for self, staff QR and staff manual; the member can still sign in | pass (403 MEMBERSHIP_EXPIRED) |
| API: suspended refused (old session and staff); sign-in refused | pass (403 MEMBER_NOT_ACTIVE, 403 MEMBERSHIP_SUSPENDED) |
| API: status EXPIRED with a future date refused | pass (403 MEMBER_NOT_ACTIVE) |
| API: a hidden throwaway member counts but isn't listed to members; staff see them; shown again when visible | pass (no email or QR token in the public list) |
| App: expired member with a plan: Home Expired card, no AI coach row; Check in "Can't check in · Your membership has ended"; Membership "Expired 5 days ago" | pass |
| App: expired member without a plan: Home opens (BUG-0046 re-test) | pass |
| App: active, 3 days left, with and without a plan: Home membership card, "Days left 3"; check-in works | pass |
| App: end date passed but status still ACTIVE (before the daily expiry job): Home, Check in, Membership and AI agree | fail (BUG-0195) |
| App: member suspended while signed in: slide shows "Your membership isn't active"; after a relaunch Home shows Suspended | pass |
| App: staff check-in sent while Check in is open, then a slide | pass (checked-in card, Here now 1) |
| App: Home after a staff check-out has no checked-in row | pass |
| App: Today card 2,310 kcal left matches Nutrition | pass |
| App: weight card (84 kg, goal 76 kg, weigh-in due) | pass |
| App: greeting in the evening ("Good evening") | pass (morning, afternoon and late night not re-tested: time of day) |
| Hierarchy: Check in slider, QR button and tab labels | pass |
| Hierarchy: Who's here and Membership back button reads "Back" (BUG-0069 re-test) | pass |
| Light mode: Home, Who's here, Check in, QR sheet, Membership; status bar readable (BUG-0097), switch off state (BUG-0109) | pass |
| AX5: Home cards wrap in full (BUG-0119 re-test) | pass |
| AX5: Check in status row wraps; slider reads "Slide" (BUG-0120 re-test) | pass |
| AX5: QR sheet, Who's here and its switch, Membership | pass |
| AX5: tab bar labels (BUG-0130 re-test) | pass |
| AX5: Me (Badges strip, Membership and Fitness profile cards) | fail (BUG-0196) |
| Text size changed while the app is open (BUG-0110, BUG-0128) | not tested (each change used a relaunch) |
| Card loading and error states, a slow API | not tested (the shared API can't be slowed or stopped) |
| Expired member: chat blocked | not tested (chat data belonged to the chat/community agent this run) |
| Not-yet-started membership | not tested (memberships have no start date) |

### Bugs found

- BUG-0195 (medium): once a membership's end date has passed but its status is still ACTIVE (every day from
  midnight until the expiry job at 01:00 UTC, which is 09:00 in Manila), Home shows "Active · Days left 0" and
  the AI coach row, and the AI coach answers. Check in offers the slider but refuses the check-in, and Membership
  says "Expired 1 day ago". Reproduced twice in the app and twice through the API.
- BUG-0196 (medium): Me at AX5: label/value rows don't stack, so values run down one letter per line
  ("Intermediate", "4 days"), "Membershi/p" and "Nove/mber" break, the membership number isn't shown, Edit is cut
  off and badge names are truncated. Seen twice, before and after a relaunch.

No duplicates. BUG-0046, 0069, 0097, 0109, 0119, 0120 and 0130 were re-tested and hold.

### Not testable on the simulator

Scanning a real QR with a camera, haptics on check-in and check-out, and the attendance reminder push.

### Notes

- Suspected, not reproduced: the API's check-in and the expiry job compare `expiry_date` with the server's local
  midnight (`new Date().setHours(0, 0, 0, 0)`), not the gym's timezone. On a server running in UTC, a member whose
  membership ended yesterday in Manila would pass the check-in date check from 00:00 to 08:00 Manila time. The
  local API runs on Manila time and couldn't be restarted, so this run couldn't show it. It's recorded in
  BUG-0195's notes for a fixed-clock unit test.
- Test data: two throwaway members (`qa+throwaway-…@example.com`) were created and removed by the helper; their
  check-ins, privacy rows, profiles and AI conversations were deleted first. The fixture member was left checked
  out, hidden from Who's here (its default), and on scenario `clean`. The API checks added a few 0-minute visits
  to the fixture member's Recent visits, as the flows do.
- Flow tooling: in ad-hoc flows, `takeScreenshot` with a `../` path fails and stops the flow; plain names work.
  A dev-build LogBox toast ("Open debugger to view warnings.") can cover the tab bar, and `open-checkin.yaml` once
  timed out right after sign-in although the screen was right. At AX5 the Check in header is tall, so
  `Show my QR instead` needs a scroll first. Tapping the Me "Dark mode" switch by text with `index: 1` hits the
  label; a point tap works.
