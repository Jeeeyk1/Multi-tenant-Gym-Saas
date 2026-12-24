# Mobile fix round final check — 2026-12-24 (simulator C)

## Run 1: final short check of the mobile fix round

- **Build:** `fix/mobile-rc-round@c94e55c4` (not merged), with no uncommitted app changes. Metro on 9005 from the
  `mobile-fixes` worktree; the API on 9001 runs develop; scenarios ran from the develop checkout against the local
  dev database.
- **Device:** "FitOps QA C" simulator, iPhone 17 Pro, iOS 26.4 (UDID 7BA1A9EC…), dark appearance
- **Who:** `qa-workouts` agent, 2026-12-24 from 08:09 local time

Credentials came from `db/qa/with-fixture-env.sh` and reached Maestro only as `-e` values. Maestro's console output
was piped through a filter that masks the passwords, and its output went to the session scratchpad, outside the repo.
Every Maestro command passed `--udid` and ran under a perl alarm time limit. AX5 is `content_size
accessibility-extra-extra-extra-large`, and every AX5 check started from a relaunch. Another agent used simulator
001BA59B at the same time.

Changes under test: BUG-0234 (c5255903, dock labels keep 11 pt at every size), BUG-0236 (8fe461bb, dock tab badges
keep their size like the labels) and the AX5 flow changes (c9ce7943 and 432c8664: sign-in by the keyboard's keys,
Enter after the routine name).

### AX5 checks

| Check | Result |
|-------|--------|
| Member dock at AX5: Home, Train, Check in, Chat and Me whole and at the fixed small size; the Check in dot fits (staff checked the member in first, then out) | pass: all five labels whole on every tab, the selected tab's pill holds its label, the green dot sits on the Check in icon's corner. The member dock has no count badges; the dot is its only badge |
| `workouts/01` at AX5 (sign-in by keyboard, Enter after the routine name) | pass (2 of 2): run 1 from a clean member; run 2 first had to delete run 1's "QA Push day", which failed on a flow timing issue (below) and passed after the subflow fix |
| Train at AX5 after the dock change: stats, Start workout, Leaderboard and Progress calendar rows, My workouts, Recent sessions, Deload week | pass |
| Leaderboard at AX5: title, Rankings / My PRs, empty state, + | pass |
| Active workout at AX5: header, set table, keyboard bar (− / + / Done set), Add set, Add exercises, Finish workout | pass |
| Rest timer bar at AX5 | fail (BUG-0237): the countdown is cut to "1:2" over its ring and −15 / +15 read "−1" / "+1" |
| Summary at AX5: tiles stacked, scrolls to the overload note and Done; Done lands on Train | pass |
| Badges at AX5: equipped slots and list rows | pass |
| Routine editor at AX5: Delete workout reachable above the Save workout bar | pass: whole when the editor is scrolled to the end |

### Regression (default text size)

| Flow | Result |
|------|--------|
| workouts/01-create-routine | pass |
| workouts/02-log-sets-and-finish | pass |
| workouts/03-history | pass |
| workouts/04-empty-workout-discard | pass |
| workouts/05-keyboard-done-set | pass |
| overload-badges/01-silver-streak (`overload-silver-ready`) | pass |
| nutrition-calendar/01-quick-add (`clean`) | pass |
| ai-coach/01-open-coach | pass (makes no AI request; 0 of the 8-request budget used) |

5/5, 1/1, 1/1 and 1/1 on the first run, with the delete subflow change below.

### Bugs found

- **BUG-0237** (medium): Rest timer bar at AX5: the countdown is cut to "1:2" over the ring and the −15 / +15 buttons
  read "−1" / "+1". Reproduced 2 of 2. Not caused by this round: `RestTimerBar.tsx` is unchanged since 46242599,
  and its clock and button text have no size cap inside the fixed ring and 44 pt buttons. VoiceOver labels are right.

### Notes

- **Flow fix (local, not committed):** `subflows/delete-qa-routines.yaml` now scrolls to "Delete workout" with
  `centerElement: true`. At AX5 `scrollUntilVisible` stopped with the button half under the Save workout bar, the tap
  missed, and "Delete" was never shown. Not an app bug: the button is whole when scrolled to the end. With the change
  `workouts/01` passed at AX5 with a routine to clean up, and the default-size suite passed with it.
- Ad-hoc flows were in the session scratchpad: `dock.yaml` (staff check-in through `checkin-qa.js`, every tab, then
  staff check-out), `spot.yaml` (Train, Leaderboard, active workout, summary, Badges), `rest.yaml` and `editdel.yaml`.
- Not tested on the simulator: haptics, lock-screen rest alerts, HealthKit, real-device performance.
- Clean-up: scenario `clean` (the run before nutrition wiped 5 sessions and 2 streak badges; the final one found
  nothing left); flow 03 deleted "QA Push day"; the nutrition flow deleted its meal; the member's check-in was closed
  by staff; the text size is back to `large`.
- No secret was printed. Passwords went only through `db/qa/with-fixture-env.sh` and `-e`, with the console output
  masked. No `.env` file, the seed, or Maestro's `commands.json`/`maestro.log` was read.
