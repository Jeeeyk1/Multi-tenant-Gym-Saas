# Mobile fixes re-check — 2026-12-24 (simulator C)

## Run 1: re-check of the last mobile fixes

- **Build:** `fix/mobile-rc-round@88c03d0e` (not merged), with no uncommitted app changes. Metro on 9005 from the
  `mobile-fixes` worktree; the API on 9001 runs develop; scenarios ran from the develop checkout against the local
  dev database.
- **Device:** "FitOps QA C" simulator, iPhone 17 Pro, iOS 26.4 (UDID 7BA1A9EC…), dark appearance
- **Who:** `qa-workouts` agent, 2026-12-24 from 05:30 local time

Credentials came from `db/qa/with-fixture-env.sh` and reached Maestro only as `-e` values. Maestro's console output
was piped through a filter that masks the password. Every Maestro command passed `--udid` and ran under a perl alarm
time limit. AX5 is `content_size accessibility-extra-extra-extra-large`, and every AX5 check started from a relaunch.
Another agent used simulator 001BA59B with the same fixture member during the run.

Fixes under test: BUG-0206, BUG-0218, BUG-0219, BUG-0220 and BUG-0221, each re-tested twice at AX5. The shared `Text`
change (99786b13: a fresh native view when the line limit changes) was regression-tested at the default size.

### Scripted flows (default text size)

| Flow | Result |
|------|--------|
| workouts/01-create-routine | pass |
| workouts/02-log-sets-and-finish | pass |
| workouts/03-history | pass |
| workouts/04-empty-workout-discard | pass |
| workouts/05-keyboard-done-set | pass |
| overload-badges/01-silver-streak (`overload-silver-ready`, scroll-first popup subflow) | pass |

5/5 and 1/1 on the first run, with no selector changes. `open-train` now scrolls up to Start workout.

### Fix re-tests (AX5)

| Check | Result |
|-------|--------|
| BUG-0206: Bench and Squat added; every set number the same readable size | pass (2 of 2; BUG-0206 fixed) |
| BUG-0218: Workout history strip shows Sessions, Total min and Avg min stacked, whole words | pass (2 of 2) |
| BUG-0218: session detail shows Minutes, Exercises and Sets (and Volume) stacked, whole words | pass (2 of 2; BUG-0218 fixed) |
| BUG-0218 area: workout summary after finishing, tiles | pass (2 of 2): stacked, whole words |
| BUG-0218 area: workout summary after finishing, Done | fail (BUG-0222, new): Done is below the screen and the summary doesn't scroll; Back reaches Train with the session saved |
| BUG-0219: picker, selected row's "1" in full in its circle | pass (2 of 2; BUG-0219 fixed) |
| BUG-0220: Train's Deload week row, "Plan a lighter week" wraps in full on 4 launches | fail (BUG-0220, kept open): cut to "Plan a lighter we" on 3 of 4 launches in run 1 and 4 of 4 in run 2 |
| BUG-0221: Timer only > Cardio, "00:00" on one line clear of the ring from the first frame | pass (2 of 2; BUG-0221 fixed): "00:12" later also clear; End workout saves |
| Active workout at AX5: Add set, Add exercises, reorder mode Done and full names | pass (2 of 2) |
| workouts/01 at AX5 (optional) | not tested (flow only): `subflows/sign-in.yaml` taps Continue under the keyboard on the gym code screen, typing "DEVGYMY"; not an app bug |

### Default text size spot-check

Compared with the default-size screenshots taken on this simulator before the fixes (04:37–04:41).

| Check | Result |
|-------|--------|
| Train (stats, Start workout, rows, Recent sessions, Deload week, All time) and Leaderboard | pass (same layout) |
| Active workout (set rows, Add set), picker with a selection, reorder mode | pass (same layout) |
| Badges (equipped slots, three across) | pass (same layout; some medals differ because different badges are earned) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0222 | medium | Workout summary at AX5: the stacked stat tiles push Done (and the overload list) below the screen, and the summary doesn't scroll |

Board updates: BUG-0206, BUG-0218, BUG-0219 and BUG-0221 set to fixed in `fix/mobile-rc-round@88c03d0e`, each with
a note and screenshots. BUG-0220 kept open with a note.

### Notes

- BUG-0222 is a regression from the BUG-0218 fix (2868127c). `WorkoutStatTiles` is shared by
  `components/workout/WorkoutSummary.tsx`, whose root is a plain centred `View`. The tiles now fill the screen at AX5,
  and the progress list and Done sit below it. It wasn't seen in the AX5 sweep at `ae5524aa`.
- BUG-0220: the `Text` key change didn't help. The row still keeps room for a second line and draws one.
- **Ad-hoc flow fixes, not app bugs:** the history flow tapped the first "Strength" row after scrolling, which
  missed. It then waited for "Bench Press", which is below the fold at AX5, and in run 2 it expected Strength at the
  top after a Cardio session was saved. All were fixed in `.qa-output/recheck-c/f/` (gitignored), which also has the
  summary flow (leaves with Back when Done isn't on screen) and the 4-launch Deload flow.
- **Suggested shared-flow fix:** `subflows/sign-in.yaml` can't run at AX5. Continue on the gym code screen and the
  Password field (BUG-0214) are under the keyboard. Tapping a heading first to close the keyboard, as the ad-hoc AX5
  sign-in does, would let the flows run at AX5.
- Not tested on the simulator: haptics, lock-screen rest alerts, HealthKit, real-device performance.
- Clean-up: scenario `clean` (9 sessions and 2 streak badges wiped; flow 03 had already deleted "QA Push day"), and
  the text size is back to `large`. The app was left signed out by the AX5 `workouts/01` attempt.
- No secret was printed. Passwords went only through `db/qa/with-fixture-env.sh` and `-e`, with the console output
  masked. No `.env` file, the seed, or Maestro's `commands.json`/`maestro.log` was read.
