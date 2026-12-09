# Workouts test runs — 2026-12-10 (re-test)

## Run 1: re-test of BUG-0012 and BUG-0029 to BUG-0031 on fix/qa-round-2 (not merged)

- **Build:** `fix/qa-round-2@0fdfa26` (debug build, Metro on port 9005 serving the branch, API on the branch)
- **Device:** iPhone 17 Pro simulator, iOS 26.4
- **Who:** `qa-workouts` agent

### Scripted flows

| Flow | Result |
|------|--------|
| 01-create-routine | pass |
| 02-log-sets-and-finish | pass |
| 03-history | pass |
| 04-empty-workout-discard | pass |

### Bug re-tests

Each was checked twice with the board's steps. Screen-reader checks used `maestro hierarchy`, not VoiceOver.

| Check | Bug | Result |
|-------|-----|--------|
| Workout history back button reads "Back"; session detail has no icon glyphs in the tree (workout type and exercise icons hidden) | BUG-0029 | pass (fixed) |
| Calendar day sheet shows "2:16 AM · 1 min" and reads "Strength, 2:16 AM, 1 minute", the same as Workout history | BUG-0030 | pass (fixed) |
| Scenario `deload-recent`: Train's "Build your first workout" and "No sessions yet" have no glyph elements; Me Membership card reads "Membership, number MBR-DEV001, plan Monthly Plan, expires November 26, 2027" | BUG-0031 | pass (fixed) |
| Weigh-in of 72.25 kg: Home, Me > Fitness profile and the Edit profile form all show 72.25 kg; in lb all three show 159.3 lb (goal 167.6 lb) | BUG-0012 | pass (fixed; onboarding not re-run) |

### Exploration around the fixes

| Area | Check | Result |
|------|-------|--------|
| Weigh-in | The "Today's weight" field is visible and labelled in the sheet | fail (BUG-0034) |
| Weigh-in | A comma decimal ("72,5") becomes 72.5 and Save is enabled | pass |
| Weigh-in | Empty, "." or letters keep Save disabled | pass |
| Weigh-in | 72.255 kg saves as, and shows, 72.26 kg | pass |
| Weigh-in | A weight outside 30–300 kg gets a readable message | fail (BUG-0035) |
| Weigh-in | Below the goal, the card no longer says "to go" | fail (BUG-0036) |
| Weigh-in | The "You reached your goal weight!" notice reads without an icon glyph | fail (BUG-0037) |
| Weigh-in | Weight in lb on Home, Fitness profile and Edit profile | pass |
| History | Session detail times ("Today · 2:16 AM – 2:17 AM") | pass |
| History | Load more | not tested (the member had 1 session) |
| Finish | Server fully down (connection refused) | not tested (didn't stop the shared local API) |
| Device only | Haptics, lock-screen rest alert, HealthKit, VoiceOver itself | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0034 | high | Weigh-in sheet: the "Today's weight" field has no height, so its label and the typed number can't be seen |
| BUG-0035 | medium | Weigh-in: a weight outside 30–300 kg shows the raw API message "weightKg must not be less than 30 (Ref: …)" |
| BUG-0036 | low | Home weight card says "3.75 kg to go" after the member has passed their goal weight |
| BUG-0037 | low | Home weight card: VoiceOver reads the info icon glyph at the start of "You reached your goal weight!" |

None of these four is a regression from this branch: the field style dates from 2026-11-23 and the "to go" line
was unchanged by the fix.

### Notes
- Units can only be changed by redoing onboarding, which saves a new plan. For the lb check, the fixture
  profile's unit system was switched in the local database and switched back to metric afterwards.
- The weigh-in field can only be focused by tapping the thin line above Save (BUG-0034). The first tap on Save
  only closes the keyboard, so ad-hoc flows tap a neutral spot first.
- `maestro hierarchy` hung twice with the keyboard open. That's a tool problem, not an app bug. Ad-hoc runs cap it
  at 60 s.
- Cleanup: both weigh-ins were deleted and the profile weight set back to 84 kg. The member is on scenario
  `clean` (no sessions, no deload weeks, no saved workouts), and units are back to metric.
