# Workouts — test catalogue

My workouts, the routine builder, the active workout, sets, the rest timer, finishing and history. Feature
spec: `docs/00-product/member-app-feature-notes.md` §4.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/workouts/`, **explore** means
exploratory testing by `qa-workouts`, and **phone** means a manual check on a real device.

Latest results are from `fix/qa-round-3@d154133` (2026-12-11, regression pass in `runs/2026-12-11-regression.md`, not merged) where marked "2026-12-11 regression"; otherwise branch `fix/qa-round-2@e9e1911` (2026-12-10, run 4, not merged) for the checks run then, `fix/qa-round-2@e7e0bb2` (2026-12-10, run 2) for that run's other checks, and `fix/qa-round-2@0fdfa26` (2026-12-10, run 1) for the rest of that day's checks; then `develop@77e9f94` (2026-12-09); other rows are from `develop@c562c01` (2026-12-08) and branch `fix/workouts-qa-round-1` ("round 1").

## Builder (routines)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-B01 | Create a workout with two exercises from the picker and save it; it shows on Train | flow 01 | pass (d154133, 2026-12-11 regression) |
| WK-B02 | Picker: search, select, and the Add button stays above the keyboard | flow 01, explore | pass (BUG-0001 fixed in #74) |
| WK-B03 | Empty or whitespace-only name is rejected | explore | pass |
| WK-B04 | Long name is capped at 80 characters and trimmed | explore | pass |
| WK-B05 | The same exercise can be added twice and shows as "Added" in the picker | explore | pass |
| WK-B06 | Drag to reorder | explore | pass |
| WK-B07 | Remove an exercise, then Undo restores it in its old position | explore | pass (BUG-0006 fixed, re-tested 77e9f94) |
| WK-B08 | Leaving with unsaved changes asks Keep editing / Discard | explore | pass |
| WK-B09 | Opening a saved workout shows every exercise as its own row | explore | pass (BUG-0005 fixed, re-tested 77e9f94) |
| WK-B10 | Delete a saved workout | flow 01/03 cleanup | pass (d154133, 2026-12-11 regression) |
| WK-B11 | Drag reorder on a freshly opened saved workout keeps one row per exercise | explore | pass (77e9f94) |
| WK-B12 | Train empty states ("Build your first workout", "No sessions yet"): icons hidden from screen readers | explore | pass (BUG-0031 fixed on fix/qa-round-2, 0fdfa26) |

## Active workout and sets

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-A01 | Start a saved workout from its editor | flow 02 | pass (d154133, 2026-12-11 regression) |
| WK-A02 | Start an empty workout from the Start workout sheet | flow 04 | pass (d154133, 2026-12-11 regression) |
| WK-A03 | Log weight and reps, tick the set | flow 02 | pass (d154133, 2026-12-11 regression) |
| WK-A04 | Add a set (becomes set 4) | flow 02 | pass (d154133, 2026-12-11 regression) |
| WK-A05 | Swipe to delete a set; sets renumber | explore | pass |
| WK-A06 | Limits: weight 1000 kg, reps 1000, seconds 36000 | explore | pass |
| WK-A07 | Time mode (Plank) logs seconds | explore | pass |
| WK-A08 | Typing 0 reps is never replaced by last time's value; ticking it is refused | explore | pass (BUG-0007 fixed, re-tested 77e9f94) |
| WK-A09 | Weights with 2 decimals show the same in the set row, history and totals | explore | pass (BUG-0009 fixed, re-tested 77e9f94) |
| WK-A10 | Workout options sheet: Reorder and Discard (VoiceOver labels) | flow 04, explore | pass (Discard in flow 04, d154133, 2026-12-11 regression; Reorder not re-run) |
| WK-A11 | Exercise options sheet and routine exercise settings sheet open | explore | pass |
| WK-A12 | Discard an empty workout; nothing is saved | flow 04 | pass (d154133, 2026-12-11 regression) |
| WK-A13 | The next set's greyed-out value never offers 0 | explore | pass (77e9f94) |
| WK-A14 | A ticked set left with no reps or seconds when its edit ends is un-ticked (retyping through 0 doesn't un-tick) | explore | pass (round 1) |
| WK-A15 | Time mode: 0 seconds can't be ticked; a ticked set edited to 0 seconds un-ticks | explore | pass (77e9f94) |

## Rest timer

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-R01 | Ticking a set starts rest | flow 02 | pass (d154133, 2026-12-11 regression) |
| WK-R02 | +15 / −15; −15 past zero ends rest | flow 02, explore | pass (+15 in flow 02, d154133, 2026-12-11 regression) |
| WK-R03 | Skip rest | flow 02 | pass (d154133, 2026-12-11 regression) |
| WK-R04 | Finish while rest is running | explore | pass |
| WK-R05 | Lock-screen "Rest over" notification | phone | not tested (simulator) |
| WK-R06 | Haptic when rest ends | phone | not tested (simulator) |

## Finish and save

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-F01 | Unticked sets ask "Finish workout?" before saving | flow 02 | pass (d154133, 2026-12-11 regression) |
| WK-F02 | Nothing ticked asks "Nothing logged yet" | explore | pass |
| WK-F03 | Summary appears; Done lands on Train | flow 02 | pass (d154133, 2026-12-11 regression) |
| WK-F04 | Server doesn't respond: save fails with Retry / Keep editing / Discard after about 20 s | explore | pass (BUG-0008 fixed, re-tested 77e9f94) |
| WK-F05 | Server fully down (connection refused): error state and Retry | explore | not tested (77e9f94: shared local API not stopped) |
| WK-F06 | Retry after a failed save saves once (no duplicate) | explore | pass (77e9f94, history 3 → 4) |
| WK-F10 | Keep editing after a failed save, then Finish again, saves once | explore | pass (77e9f94) |
| WK-F11 | Discard workout from the save error state saves nothing, even when the server then resumes | explore | pass (77e9f94) |
| WK-F07 | Overload celebration on a set that beats last time | explore | pass |
| WK-F09 | A token refresh that times out keeps the member signed in and the save retryable | explore | not tested (code review only) |
| WK-F08 | Health sync on save | phone | not tested (simulator, HealthKit declined) |

## History

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-H01 | New session shows in Workout history with its exercises, sets and units | flow 03, explore | pass (d154133, 2026-12-11 regression) |
| WK-H02 | Session detail opens | flow 03 | pass (d154133, 2026-12-11 regression) |
| WK-H03 | History and calendar day sheet counts match | explore | pass |
| WK-H04 | VoiceOver labels read durations correctly ("1 minute") | explore | pass in history and calendar day sheet (BUG-0010 fixed, re-tested 77e9f94) |
| WK-H05 | Load more (more than 20 sessions) | explore | not tested (0fdfa26: member had 1 session) |
| WK-H06 | Calendar day sheet shows session times in the same format as Workout history | explore | pass (BUG-0030 fixed on fix/qa-round-2, 0fdfa26) |
| WK-H07 | Workout history back button and session detail icons are labelled or hidden for screen readers | explore | pass (BUG-0029 fixed on fix/qa-round-2, 0fdfa26) |
| WK-H08 | Session detail shows the date and start–end times in the same format as history | explore | pass (d154133, 2026-12-11 regression: "Today · 6:23 AM – 6:23 AM") |

## Other screens checked in workouts runs

Not workouts features, but re-tested by `qa-workouts` because they sit next to its screens.

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-O01 | Me: the Membership card reads only its text for screen readers | explore | pass (BUG-0031 fixed on fix/qa-round-2, 0fdfa26) |
| WK-O02 | A body weight with 2 decimals (72.25 kg) shows the same on Home, Fitness profile and Edit profile, in kg and lb | explore | pass (BUG-0012 re-checked after the weigh-in fix, e7e0bb2: 72.25 kg on all three; lb from 0fdfa26) |
| WK-O03 | Weigh-in sheet: the "Today's weight" field is visible and labelled | explore | pass (BUG-0034 fixed on fix/qa-round-2, e7e0bb2) |
| WK-O04 | Weigh-in: comma decimals are accepted; empty, "." and letters keep Save disabled | explore | pass (0fdfa26) |
| WK-O05 | Weigh-in: a weight outside 30–300 kg gets a readable message | explore | pass in kg and lb (BUG-0035 fixed on fix/qa-round-2, e7e0bb2); lb limits themselves rejected (BUG-0039) |
| WK-O06 | Weight card below the goal doesn't say "to go" | explore | pass (BUG-0036 fixed on fix/qa-round-2, e7e0bb2) |
| WK-O07 | Goal reached notice reads without an icon glyph | explore | pass (BUG-0037 fixed on fix/qa-round-2, e7e0bb2) |
| WK-O08 | Weigh-in in lb: the limits the message shows (66.2 and 661.3 lb) are accepted | explore | pass (2026-12-10 Run 3, BUG-0039 fixed) |
| WK-O09 | Weigh-in exactly at the goal reads "reached"; back above the goal reads "… to go" with no goal-reached notice | explore | pass (e7e0bb2) |
| WK-O10 | Weigh-in plan-updated notice only says "Nice progress!" when the weight moved toward the goal | explore | pass (BUG-0043 fixed on fix/qa-round-2, e9e1911) |
| WK-O11 | Leaderboard: + reads "Submit a PR"; Camera, Gallery and Remove photo are labelled with no glyphs | explore | pass (BUG-0038 fixed on fix/qa-round-2, e7e0bb2) |
| WK-O12 | Submit PR: Remove photo brings back Camera and Gallery | explore | pass (e7e0bb2) |
| WK-O13 | Submit PR: a comma decimal weight ("61,5") is read as 61.5, in the 1RM preview and when saved | explore | pass (BUG-0040 fixed on fix/qa-round-2, e9e1911) |
| WK-O14 | Submit PR: the Weight and Reps inputs are labelled for screen readers | explore | pass (BUG-0041 fixed on fix/qa-round-2, e9e1911) |
| WK-O15 | Submit PR: a weight outside the API's 1–999 kg gets a readable message before the photo uploads | explore | pass (BUG-0042 fixed on fix/qa-round-2, e9e1911) |
| WK-O16 | Submit PR: ".", 0 reps and no photo each get a readable message and nothing uploads; "61," is read as 61 kg | explore | pass (e9e1911) |
| WK-O17 | Submit PR: 61 reps shows "Enter reps between 1 and 60." before the photo uploads | explore | pass (e9e1911) |
