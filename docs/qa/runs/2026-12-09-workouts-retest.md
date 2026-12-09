# Workouts test runs — 2026-12-09 (re-test)

## Run 1: re-test of BUG-0005 to BUG-0010 after #76

- **Build:** `develop@77e9f94` (debug build, Metro on port 9005)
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

Each was reproduced with the board's steps twice.

| Check | Bug | Result |
|-------|-----|--------|
| Saved 2-exercise workout opened fresh after relaunch: rows at y 236–332 and 340–436, one per exercise | BUG-0005 | pass (fixed) |
| Remove a row: toast label is exactly "Removed Barbell Bench Press - Medium Grip"; Undo is its own element and restores the row in place | BUG-0006 | pass (fixed; checked in the accessibility tree, VoiceOver not driven) |
| Bench press (last 40 × 8): 62.5 kg × 0 reps, tick: refused, 0 kept, no rest, set 2's greyed-out value 40 × 8 | BUG-0007 | pass (fixed) |
| API paused during Finish: "Couldn't reach FitOps…" with Try again / Keep editing / Discard workout within 25 s; Try again and Keep editing → Finish each saved one session | BUG-0008 | pass (fixed) |
| 62.5 × 8 + 12.345 × 5: row 12.35, summary and history volume 561.75 kg, next workout's Last 12.35 × 5; 22.25 kg gives 611.25 kg in both places | BUG-0009 | pass (fixed) |
| Labels read "1 minute" in Workout history and the calendar day sheet | BUG-0010 | pass (fixed) |

### Exploration around the fixes

| Area | Check | Result |
|------|-------|--------|
| Builder | Drag reorder on a freshly opened saved workout | pass |
| Sets | Time mode (Plank): 0 seconds tick refused | pass |
| Sets | Time mode: ticked 30 s edited to 0 un-ticks when the edit ends | pass |
| Finish | Discard workout from the save error state, then server resumes: nothing saved | pass |
| Finish | Server fully down (connection refused) | not tested (didn't stop the shared local API) |
| History | Calendar day sheet time format matches Workout history | fail (BUG-0030) |
| History | Workout history back button and session detail icons have proper labels | fail (BUG-0029) |
| History | Load more | not tested (member has 5 sessions) |
| Device only | Haptics, lock-screen rest alert, HealthKit, VoiceOver focus and the 15 s screen-reader toast | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0029 | low | Workout history and session detail: VoiceOver reads icon glyphs (back button, workout type and exercise icons) |
| BUG-0030 | low | Calendar day sheet shows session times with a leading zero (08:18 PM) while Workout history shows 8:18 PM |

### Notes
- The save error button reads "Try again", not "Retry". An ad-hoc assertion on "Retry" failed at first, so that
  was a test selector problem, not an app bug.
- In one ad-hoc run, the first "Start workout" check in `open-train.yaml` failed and its retry recovered. That's
  expected flow behaviour.
- The "Removed …" toast covers the Edit workout header (Back, Start) for its 5 s. Not filed. The toast is by
  design, and tapping it dismisses it.
- Sessions saved during this run (5 today) are left in the fixture member's history. The QA routine was deleted.
