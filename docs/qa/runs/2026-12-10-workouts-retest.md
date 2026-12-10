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

## Run 2: re-test of BUG-0034 to BUG-0038 on fix/qa-round-2 (not merged)

- **Build:** `fix/qa-round-2@e7e0bb2` (debug build, Metro on port 9005 serving the branch, API on the branch)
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
| Weigh-in sheet shows the "Today's weight" label, a full-height input with the kg suffix and Save below it; tapping the box focuses it and 72.25 is visible while typing and after the keyboard closes | BUG-0034 | pass (fixed) |
| 25, 29.99, 300.01 and 350 kg show "Enter a weight between 30 and 300 kg." and Save stays disabled; 30 and 300 kg enable Save; a tap on the disabled Save sends nothing and no raw API text appears. In lb, 50 and 700 lb show "Enter a weight between 66.1 and 661.4 lb." | BUG-0035 | pass (fixed); the lb limits themselves are rejected (BUG-0039) |
| At 72.25, 75.5 and 76 kg (goal 76 kg, loss plan) the card says "Goal 76 kg · reached"; in lb "Goal 167.6 lb · reached" | BUG-0036 | pass (fixed) |
| The goal notice's label is exactly "You reached your goal weight! Tap to set your next goal."; 0 glyph elements on Home | BUG-0037 | pass (fixed) |
| Leaderboard + reads "Submit a PR"; Camera, Gallery and Remove photo are labelled with no glyphs | BUG-0038 | pass (fixed) |
| 72.25 kg after the weigh-in change: Home, Me > Fitness profile and the Edit profile form all show 72.25 | BUG-0012 | pass (still fixed) |

### Exploration around the fixes

| Area | Check | Result |
|------|-------|--------|
| Weigh-in | Typing exactly the limits the lb message shows (66.1 and 661.4 lb) | fail (BUG-0039) |
| Weigh-in | Exactly at the goal (76 kg) reads "reached"; back above it (80, 83 kg) reads "4 kg to go" / "7 kg to go" | pass |
| Weigh-in | Plan-updated notice after gaining 3 kg on a loss plan | fail (BUG-0043) |
| Leaderboard | Remove photo brings back Camera and Gallery | pass |
| Leaderboard | Comma decimal weight "61,5" in Submit PR | fail (BUG-0040) |
| Leaderboard | Weight and Reps inputs have screen-reader labels | fail (BUG-0041) |
| Leaderboard | A 1000 kg PR gets a readable message | fail (BUG-0042) |
| Weigh-in | Gain-direction plan past the goal | not tested (fixture plan is loss) |
| Leaderboard | Weight below 1 kg, reps above 60 | not tested (time) |
| Leaderboard | Camera button | not tested (simulator has no camera) |
| Device only | Haptics, lock-screen rest alert, HealthKit, VoiceOver itself | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0039 | low | Weigh-in in lb: typing the limits the message shows (66.1 or 661.4 lb) is rejected |
| BUG-0040 | medium | Submit PR: a weight typed with a comma ("61,5") is saved as 61 kg |
| BUG-0041 | low | Submit PR: the Weight and Reps inputs have no accessibility label |
| BUG-0042 | medium | Submit PR: a weight over 999 kg shows the raw API message "weightKg must not be greater than 999" |
| BUG-0043 | low | Weigh-in says "Nice progress!" after the member gains weight on a weight-loss plan |

None is a regression from this branch. BUG-0039 comes from the new range check, and the others were already in
the code before e7e0bb2.

### Notes
- The first PR submission showed "Internal server error" and went through on retry. That matches the Cloudinary
  upload timeouts from this network noted on BUG-0027 (environment, not filed).
- Weigh-ins of 80, 83 and 86 kg each saved a recalculated fitness plan. Cleanup removed those plans with the
  weigh-ins, so the member is back on the original 2,310 kcal plan.
- For the lb checks the fixture profile's unit system was switched in the local database and switched back to
  metric afterwards, as in Run 1.
- `maestro hierarchy` still hangs now and then with the keyboard open. Ad-hoc runs cap it at 60 s.
- Cleanup: all 6 weigh-ins, 3 recalculated plans and 1 PR submission were deleted, and the profile weight was set
  back to 84 kg (metric). Scenario `clean` was seeded (it removed flow 02's session). Home shows 84 kg, "Goal 76 kg ·
  8 kg to go" and 2,310 kcal.

## Run 3 (integrator, ad-hoc flows)

- **Build:** `fix/qa-round-2@13e0496`, iPhone 17 Pro simulator (iOS 26.4). Run by the integrator session with two
  ad-hoc Maestro flows, after three qa-workouts attempts stalled (the simulator had shut down during a reboot and
  the Maestro driver couldn't start).
- **BUG-0039:** pass.
  - lb: 66.1 and 661.4 lb show "Enter a weight between 66.2 and 661.3 lb."; 66.2 and 661.3 lb clear it.
  - kg: 29.99 kg shows "Enter a weight between 30 and 300 kg."; 30 kg clears it.
  - Nothing was saved; the member is back on metric.
- **Flow note:** tapping the visible "Today's weight" label doesn't focus the input; target the input with
  `tapOn: {text: "Today's weight", index: 1}`.

## Run 4: re-test of BUG-0040 to BUG-0043 on fix/qa-round-2 (not merged)

- **Build:** `fix/qa-round-2@e9e1911` (debug build, Metro on port 9005 serving the branch, API on the branch)
- **Device:** iPhone 17 Pro simulator, iOS 26.4
- **Who:** `qa-workouts` agent

### Scripted flows

Each flow was run on its own with a 240 s cap, because the 4 together take longer than that.

| Flow | Result |
|------|--------|
| 01-create-routine | pass |
| 02-log-sets-and-finish | pass (the first try stopped silently at sign-in after 25 s; the retry passed) |
| 03-history | pass (the summary prints a failed first try of the `retry` in `open-train.yaml`, which then passed) |
| 04-empty-workout-discard | pass |

### Bug re-tests

Each was checked twice. Screen-reader checks used `maestro hierarchy`, not VoiceOver.

| Check | Bug | Result |
|-------|-----|--------|
| Submit PR with 61,5 × 5: preview "Est. 1RM: 71.8 kg", saved as 61.50 kg (1RM 71.75), My PRs shows "61.5 kg × 5 reps"; 80,5 × 3 previews 88.6 kg and saves 80.50 kg | BUG-0040 | pass (fixed) |
| Submit PR inputs are labelled "Weight in kilograms" and "Reps", with the typed values as their values | BUG-0041 | pass (fixed) |
| With a photo attached, 0.5 kg and 1000 kg show "Enter a weight between 1 and 999 kg.", 61 reps shows "Enter reps between 1 and 60."; nothing uploads and no submission is saved | BUG-0042 | pass (fixed) |
| Loss plan (goal 76 kg): 84 → 87 kg says "Your plan was updated to 2,360 kcal a day to match your new weight."; 87 → 84 kg says "Nice progress! Your plan was updated to 2,310 kcal a day." | BUG-0043 | pass (fixed) |

### Exploration around Submit PR

| Area | Check | Result |
|------|-------|--------|
| Leaderboard | Weight "." shows no preview and the weight message on Submit | pass |
| Leaderboard | Weight "61," is read as 61 kg (preview 71.2 kg for 5 reps) | pass |
| Leaderboard | 0 reps shows "Enter reps between 1 and 60." | pass |
| Leaderboard | No photo shows "A photo is required." and nothing uploads | pass |
| Leaderboard | Camera button | not tested (simulator has no camera) |
| Leaderboard | Imperial member | not tested (the field is always kg; member is metric) |
| Device only | Haptics, lock-screen rest alert, HealthKit, VoiceOver itself | not tested (simulator) |

### Bugs found

None.

### Notes
- Valid submissions failed once each with "The request timed out…" and "Internal server error" and went through on
  retry. That's the Cloudinary upload issue on this network noted on BUG-0027 (environment, not filed).
- The Est. 1RM preview still shows a number for an out-of-range weight (1166.7 kg for 1000 × 5). Cosmetic, noted on
  BUG-0042, not filed.
- **Flow note:** the "Reps" caption and the Reps input now share the label "Reps", so a Maestro tap on "Reps" hits the
  caption. Target the input with `tapOn: {text: "Reps", index: 1}`; "Weight in kilograms" is unique.
- Maestro's debug output (`commands.json`) keeps typed values in plain text, including the fixture password. This
  run's copies under `.qa-output/` were deleted.
- Cleanup: 2 PR submissions, 4 weigh-ins and 4 recalculated plans were deleted and the profile weight set back to
  84 kg (metric). Scenario `clean` was seeded (it removed flow 02's session). Home shows 84 kg, "Goal 76 kg · 8 kg to
  go" and 2,310 kcal.
