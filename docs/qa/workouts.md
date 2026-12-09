# Workouts — test catalogue

My workouts, the routine builder, the active workout, sets, the rest timer, finishing and history. Feature
spec: `docs/00-product/member-app-feature-notes.md` §4.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/workouts/`, **explore** means
exploratory testing by `qa-workouts`, and **phone** means a manual check on a real device.

Latest results are from build `develop@77e9f94` (2026-12-09) for the checks re-tested that day; other rows are from `develop@c562c01` (2026-12-08) and branch `fix/workouts-qa-round-1` ("round 1").

## Builder (routines)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-B01 | Create a workout with two exercises from the picker and save it; it shows on Train | flow 01 | pass (77e9f94) |
| WK-B02 | Picker: search, select, and the Add button stays above the keyboard | flow 01, explore | pass (BUG-0001 fixed in #74) |
| WK-B03 | Empty or whitespace-only name is rejected | explore | pass |
| WK-B04 | Long name is capped at 80 characters and trimmed | explore | pass |
| WK-B05 | The same exercise can be added twice and shows as "Added" in the picker | explore | pass |
| WK-B06 | Drag to reorder | explore | pass |
| WK-B07 | Remove an exercise, then Undo restores it in its old position | explore | pass (BUG-0006 fixed, re-tested 77e9f94) |
| WK-B08 | Leaving with unsaved changes asks Keep editing / Discard | explore | pass |
| WK-B09 | Opening a saved workout shows every exercise as its own row | explore | pass (BUG-0005 fixed, re-tested 77e9f94) |
| WK-B10 | Delete a saved workout | flow 01/03 cleanup | pass (77e9f94) |
| WK-B11 | Drag reorder on a freshly opened saved workout keeps one row per exercise | explore | pass (77e9f94) |

## Active workout and sets

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-A01 | Start a saved workout from its editor | flow 02 | pass (77e9f94) |
| WK-A02 | Start an empty workout from the Start workout sheet | flow 04 | pass (77e9f94) |
| WK-A03 | Log weight and reps, tick the set | flow 02 | pass (77e9f94) |
| WK-A04 | Add a set (becomes set 4) | flow 02 | pass (77e9f94) |
| WK-A05 | Swipe to delete a set; sets renumber | explore | pass |
| WK-A06 | Limits: weight 1000 kg, reps 1000, seconds 36000 | explore | pass |
| WK-A07 | Time mode (Plank) logs seconds | explore | pass |
| WK-A08 | Typing 0 reps is never replaced by last time's value; ticking it is refused | explore | pass (BUG-0007 fixed, re-tested 77e9f94) |
| WK-A09 | Weights with 2 decimals show the same in the set row, history and totals | explore | pass (BUG-0009 fixed, re-tested 77e9f94) |
| WK-A10 | Workout options sheet: Reorder and Discard (VoiceOver labels) | flow 04, explore | pass (77e9f94) |
| WK-A11 | Exercise options sheet and routine exercise settings sheet open | explore | pass |
| WK-A12 | Discard an empty workout; nothing is saved | flow 04 | pass (77e9f94) |
| WK-A13 | The next set's greyed-out value never offers 0 | explore | pass (77e9f94) |
| WK-A14 | A ticked set left with no reps or seconds when its edit ends is un-ticked (retyping through 0 doesn't un-tick) | explore | pass (round 1) |
| WK-A15 | Time mode: 0 seconds can't be ticked; a ticked set edited to 0 seconds un-ticks | explore | pass (77e9f94) |

## Rest timer

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-R01 | Ticking a set starts rest | flow 02 | pass (77e9f94) |
| WK-R02 | +15 / −15; −15 past zero ends rest | flow 02, explore | pass (+15 in flow 02, 77e9f94) |
| WK-R03 | Skip rest | flow 02 | pass (77e9f94) |
| WK-R04 | Finish while rest is running | explore | pass |
| WK-R05 | Lock-screen "Rest over" notification | phone | not tested (simulator) |
| WK-R06 | Haptic when rest ends | phone | not tested (simulator) |

## Finish and save

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-F01 | Unticked sets ask "Finish workout?" before saving | flow 02 | pass (77e9f94) |
| WK-F02 | Nothing ticked asks "Nothing logged yet" | explore | pass |
| WK-F03 | Summary appears; Done lands on Train | flow 02 | pass (77e9f94) |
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
| WK-H01 | New session shows in Workout history with its exercises, sets and units | flow 03, explore | pass (77e9f94) |
| WK-H02 | Session detail opens | flow 03 | pass (77e9f94) |
| WK-H03 | History and calendar day sheet counts match | explore | pass |
| WK-H04 | VoiceOver labels read durations correctly ("1 minute") | explore | pass in history and calendar day sheet (BUG-0010 fixed, re-tested 77e9f94) |
| WK-H05 | Load more (more than 20 sessions) | explore | not tested (77e9f94: member has 5 sessions) |
| WK-H06 | Calendar day sheet shows session times in the same format as Workout history | explore | fail (BUG-0030) |
| WK-H07 | Workout history back button and session detail icons are labelled or hidden for screen readers | explore | fail (BUG-0029) |
