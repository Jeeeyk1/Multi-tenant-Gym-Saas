# Mobile fixes re-check 2 — 2026-12-24 (simulator C)

## Run 1: re-check of the simulator C fixes

- **Build:** `fix/mobile-rc-round@a75597a4` (not merged), with no uncommitted app changes. Metro on 9005 from the
  `mobile-fixes` worktree; the API on 9001 runs develop; scenarios ran from the develop checkout against the local
  dev database.
- **Device:** "FitOps QA C" simulator, iPhone 17 Pro, iOS 26.4 (UDID 7BA1A9EC…), dark appearance
- **Who:** `qa-workouts` agent, 2026-12-24 from 06:15 local time

Credentials came from `db/qa/with-fixture-env.sh` and reached Maestro only as `-e` values. Maestro's console output
was piped through a filter that masks the password. Every Maestro command passed `--udid` and ran under a perl alarm
time limit. AX5 is `content_size accessibility-extra-extra-extra-large`, and every AX5 check started from a relaunch.
Another agent used simulator 001BA59B at the same time.

Fixes under test: BUG-0222 (d08f35af, the summary scrolls), BUG-0220 (748e914e, whole-point line heights for capped
text, with the `Text` remount key reverted) and the gym code screen (af9e449f, Continue scrolled above the keyboard).
Each was re-tested twice at AX5.

### Scripted flows (default text size)

| Flow | Result |
|------|--------|
| workouts/01-create-routine | pass |
| workouts/02-log-sets-and-finish | pass |
| workouts/03-history | pass |
| workouts/04-empty-workout-discard | pass |
| workouts/05-keyboard-done-set | pass |
| overload-badges/01-silver-streak (`overload-silver-ready`) | pass |

5/5 and 1/1 on the first run, with no selector changes.

### Fix re-tests (AX5)

| Check | Result |
|-------|--------|
| BUG-0222: log a set, Finish workout > Finish; on "Workout saved" scroll to the overload list and Done; Done lands on Train | pass (2 of 2; BUG-0222 fixed): tiles stacked, then Volume, "Beat last time · New best: 55 kg" (run 1) / "60 kg" (run 2) and Done, all reachable; Done lands on Train |
| BUG-0222 at the default size: summary looks as before | pass: centred, Minutes / Exercises / Sets in one row, Volume below, Done; Done lands on Train |
| BUG-0220: Train's Deload week row over 4 launches per run | pass (2 of 2; BUG-0220 fixed): "Plan a lighter / week" in full on 8 of 8 launches |
| BUG-0220 area: other two-line subtitles | pass (2 of 2): Train's Leaderboard and Progress calendar rows, the Progress calendar screen, and Chat's Announcements, General and Browse channels rows wrap in full |
| Gym code screen: sign out, tap the gym code field; Continue above the keyboard; type DEVGYM, Continue | pass (2 of 2): Continue on screen above the keyboard; the field reads "DEVGYM" with no stray characters; Continue (tapped with the keyboard open) opens Welcome back |
| Welcome back: Email focused, then next; Sign in visible both times | pass (2 of 2): Sign in on screen with Email focused and after next moves to Password; the password was typed and Sign in reached Home |
| workouts/01 at AX5 with `subflows/sign-in.yaml` | not tested (flow only): the shared sign-in now gets through at AX5. The flow then stops in the builder, because after the name is typed the keyboard stays open and "Add your first exercise" is under the keyboard and the Save workout bar. Not an app bug (the keyboard's ✓ closes it) |

### Regression spot-checks

Default size, compared with the recheck C screenshots taken on this simulator before these fixes (05:44–05:46):

| Check | Result |
|-------|--------|
| Train (stats, Start workout, rows, Recent sessions, Deload week, All time) and Leaderboard | pass (same layout) |
| Active workout (set rows, Add set), picker with a selection, reorder mode | pass (same layout) |
| Badges (equipped slots, three across) | pass (same layout). First Month and First Step lost their legendary flames: rarity comes from the share of gym members holding a badge, so it is data, not layout |

AX5:

| Check | Result |
|-------|--------|
| Active workout headers (exercise name, muscle · equipment · rest, Last time, Set / Last / kg / Reps) and set rows | pass |
| Leaderboard (title, tabs, empty state, +) | pass |
| Picker (title, search, chips, selected row with its "1", names wrapping) and reorder mode | pass |

### Bugs found

None.

Board updates: BUG-0222 and BUG-0220 set to fixed in `fix/mobile-rc-round@a75597a4`, each with a note and
screenshots.

### Notes

- Password screenshots show no keyboard, because iOS leaves a secure field's keyboard out of screenshots (as noted
  in BUG-0214). Typing still went into the field.
- **Suggested shared-flow fix:** to run `workouts/01` at AX5, close the keyboard after typing the workout name
  (`pressKey: Enter`, the ✓ key) before tapping "Add (your first )?exercises?". The sign-in subflow needs no change
  for the gym code screen any more.
- Ad-hoc flows are in `.qa-output/recheck-c2/f/` (gitignored): `summary.yaml` (scrolls to Done, logs weight `W`),
  `subtitles.yaml`, `gym.yaml` (sign out, gym code, Welcome back, sign in), `ax5spot.yaml` and `rows.yaml`.
- Not tested on the simulator: haptics, lock-screen rest alerts, HealthKit, real-device performance.
- Clean-up: scenario `clean` (8 sessions and 2 streak badges wiped; flow 03 had already deleted "QA Push day"); the
  text size is back to `large`; the app is signed in as the fixture member on Home.
- No secret was printed. Passwords went only through `db/qa/with-fixture-env.sh` and `-e`, with the console output
  masked. No `.env` file, the seed, or Maestro's `commands.json`/`maestro.log` was read.
