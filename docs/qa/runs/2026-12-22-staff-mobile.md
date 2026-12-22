# Staff screens (mobile) test runs — 2026-12-22

## Run 1: BUG-0098 and BUG-0099 re-test, staff sheets and the keyboard

- **Build:** `integ/beta-round@fb48ea3` (fixes 185c62e for BUG-0098 and dad15f5 for BUG-0099; Metro on 9005 and the
  API on 9001 from this checkout). The branch moved to `d40083a` during the run; that merge changes no files under
  `apps/mobile`.
- **Device:** iPhone 17 Pro simulator, iOS 26.4, with a second simulator ("FitOps UX") booted for another session
- **Who:** `qa-staff-mobile` agent, 2026-12-22 between 3:20 and 3:50 pm device time

Accounts: the fixture staff (in the app) and owner (through flow 03's script). Test data: the throwaway
"QA Desk Member" from flow 03's script, created again for the check-in sheet check, checked in and out, then removed
by the script; the archived "QA Flow staff notice" from flow 04 was deleted from the local database at the end. No
badge was awarded and no renewal saved. No scenario was reset (the member's history wasn't touched).

### Flows

| Flow | Result |
|------|--------|
| 01-dashboard-and-tools | pass |
| 02-find-member | pass |
| 03-manual-check-in | pass |
| 04-post-announcement | pass |

All four passed together in 3 min 8 s. Maestro printed a "SpringBoard probably crashed" stack trace while closing
its driver after the run; the results were already in and the app was unaffected.

### Checks

| Check | Result |
|-------|--------|
| BUG-0098: keyboard open, nothing typed: title, search field, up to 8 results and Award badge visible; results scroll | pass (2/2) |
| BUG-0098: type 'Yumi', then 'Wes': the sheet sits just above the keyboard with the field, the match and Award badge | pass (2/2) |
| BUG-0098: tap the match with the keyboard open: selected on the first tap, Note (optional) appears, Award badge reachable (also with the Note field focused) | pass (2/2) |
| BUG-0098: tap the dim area above the sheet: it closes | pass (2/2) |
| BUG-0099: Members, search 'Test', tap the 'Members' title or the '26 total' line: keyboard closes, tab bar back | pass (2/2) |
| BUG-0099: search, then scroll: keyboard closes | pass (2/2) |
| BUG-0099: search, then tap the Active chip: the filter changes on the first tap | pass (2/2) |
| BUG-0099: tap a member row with the keyboard open: the detail opens | pass (2/2) |
| BUG-0099: check-in sheet Search: type 'Test' and scroll, keyboard closes | pass (2/2) |
| BUG-0099: check-in sheet: a row's check-in button works with the keyboard open | pass (2/2, throwaway member, checked out) |
| Check-in sheet (KeyboardAvoidingView in a transparent Modal): the sheet stays above the keyboard | pass (2/2) |
| Announcement composer: every field above the keyboard, also with Schedule for later; Publish and Cancel reachable by scrolling | pass (2/2) |
| Member detail Renew membership sheet: Amount (number pad), Payment method and Notes above the keyboard; Confirm and Cancel reachable | pass (2/2) |

### Bug verdicts

| Id | Verdict |
|----|---------|
| BUG-0098 | fixed |
| BUG-0099 | fixed |

### Bugs found

None. The three staff sheets that still use `KeyboardAvoidingView` inside a transparent Modal (check-in, announcement
composer, renew membership) all stay above the keyboard on iOS 26.4.

### Notes

- Going back from a member's detail to Members refocuses the search field, so the keyboard opens again and hides the
  tab bar; a tap on the title closes it. Not filed: iOS apps commonly restore search focus on back, and there is a
  one-tap way out.
- On the Renew sheet with the number pad, iOS 26 draws its floating key bar above the pad, so a strip of the dimmed
  screen shows between the sheet and the keys. That is the keyboard's own frame, not a layout bug.
- Maestro counts elements behind the keyboard as visible: `scrollUntilVisible` for "Cancel" in the composer stopped
  at once and the tap landed on a key. Ad-hoc checks used screenshots for what is really on screen.
- A "Refreshing..." dev banner appeared twice while the branch was being merged in this checkout (Metro reloading);
  not an app bug.
- Not tested here: anything outside the keyboard focus; the Android behaviour of the award sheet (iOS-only change).
