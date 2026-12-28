# Mobile AX5 sweep test runs — 2026-12-24

## Run 1: final re-test of the AX5 sweep (simulator C)

- **Build:** `fix/mobile-rc-round@ae5524aa` (not merged), plus the uncommitted `subflows/dismiss-badge-popup.yaml`
  change (scroll to Later first), kept because it works at AX5. Metro on 9005 from the `mobile-fixes` worktree; the
  API on 9001 runs develop; scenarios ran from the develop checkout against the local dev database.
- **Device:** "FitOps QA C" simulator, iPhone 17 Pro, iOS 26.4 (UDID 7BA1A9EC…), first launch of a fresh install
- **Who:** `qa-workouts` agent, 2026-12-24 from 04:15 local time

Two earlier attempts were stopped before judging anything, the second because another session was using its
simulator. Neither changed the board.

Credentials came from `db/qa/with-fixture-env.sh`. Every Maestro command passed `--udid` and ran under a perl alarm
time limit. AX5 is `content_size accessibility-extra-extra-extra-large` with a relaunch before each run; positions come
from `maestro hierarchy`. Another QA agent used another simulator with the same fixture member at the same time; it
doesn't touch workout data.

Fixes under test: BUG-0207, BUG-0188, BUG-0193, BUG-0204, BUG-0206, BUG-0208 and BUG-0205, each re-tested twice at AX5.

### Scripted flows (default text size)

| Flow | Result |
|------|--------|
| workouts/01-create-routine | pass |
| workouts/02-log-sets-and-finish | pass |
| workouts/03-history | pass |
| workouts/04-empty-workout-discard | pass |
| workouts/05-keyboard-done-set | pass |
| overload-badges/01-silver-streak (`overload-silver-ready`) | pass |

5/5 and 1/1 on the first run, with no selector changes. The edited `dismiss-badge-popup.yaml` was also run at AX5
on a real popup (BUG-0207, run 1): it scrolled to Later and closed the popup.

### Fix re-tests (AX5)

| Check | Result |
|-------|--------|
| BUG-0207 (`overload-silver-ready`): popup scrolls; Equip and Later reachable; it doesn't come back after closing and relaunching | pass (2 of 2: closed with Later, then with Equip after a re-seed) |
| BUG-0188: picker title "Add exercises" whole, search not clipped, several rows visible with one selected | pass (2 of 2: title on one line; about two rows show with the keyboard closed) |
| BUG-0188 area: the selected row's pick-order number | fail (BUG-0219, new) |
| BUG-0193: Train's "Leaderboard" and "Start workout" whole words | pass (2 of 2) |
| BUG-0204 (`overload-silver-ready`): Recent sessions "Strength" and date whole, "45 min" under them, "View all" under the heading | pass (2 of 2) |
| BUG-0206: Add set / Add exercises labels inside their buttons; reorder mode's Done on screen, names in full | pass (2 of 2) |
| BUG-0206: set numbers not clipped | fail (BUG-0206, kept open): one number per exercise renders tiny (Bench set 1, Squat set 2, both runs) |
| BUG-0208: Leaderboard title and Rankings tab whole; empty state clears the + button | pass (2 of 2) |
| BUG-0205: a locked badge's "N of M" sits under "Your progress" | pass (2 of 2: Momentum "3 of 4 weeks", Half-Year "2 of 6 months") |

### Other AX5 checks

| Check | Result |
|-------|--------|
| Workout history list | fail (BUG-0218): rows and date headers whole; the summary strip reads "Sessio / ns" |
| Session detail | fail (BUG-0218): set rows, overload pills and volume (2,580) fine; tiles read "Minute / s", "Exercis / es" |
| Builder (new workout, two exercises), routine card on Train, routine editor, Delete workout | pass |
| Train Deload week row | fail (BUG-0220, new): subtitle cut to "Plan a lighter we" on 3 of 4 launches |
| Timer only workout (Cardio): type list, timer, End workout, "Workout complete!" | fail (BUG-0221, new): the time wraps "00:0 / 0" on the first frame, then the digits touch the ring |
| Submit PR modal | pass: Cancel and Submit on screen, fields fit, Camera and Gallery reachable |

### Default text size spot-check

| Check | Result |
|-------|--------|
| Train (stats, Start workout, rows, Recent sessions with duration on the right, All time) | pass |
| Active workout, set rows, Add set, Add exercises, reorder mode | pass |
| Exercise picker (empty and with a selection) | pass |
| Leaderboard | pass |
| Badges (three across, equipped slots) | pass |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0218 | medium | Workout history summary strip and session detail stat tiles at AX5 break labels mid-word |
| BUG-0219 | low | Exercise picker at AX5: the pick-order number in a selected row's check circle is clipped |
| BUG-0220 | low | Train at AX5: the Deload week subtitle is clipped to "Plan a lighter we" |
| BUG-0221 | low | Timer only workout at AX5: the elapsed time wraps over the ring at start, then touches the stroke |

Board updates: BUG-0207, BUG-0188, BUG-0193, BUG-0204, BUG-0208 and BUG-0205 set to fixed in
`fix/mobile-rc-round@ae5524aa`; BUG-0206 kept open with a note (set numbers only).

### Notes

- **Not app bugs, ad-hoc flows only:** at AX5 the builder opens with the keyboard up, and tapping the "New workout"
  title doesn't close it, so a tap on "Add your first exercise" lands behind the Save bar. The keyboard's done key
  works. `subflows/open-train.yaml` assumes "Start workout" is on screen after tapping Train; at AX5 Train keeps its
  scroll position, so it can fail. The shared flows run at the default size, where neither happens.
- `overload-badges/01-silver-streak.yaml` taps "Later" directly at its end. If it is ever run at AX5, it needs the same
  scroll first as `dismiss-badge-popup.yaml`.
- The popup's "New legendary badge" heading on Level Up (Strength · Bronze) is expected: rarity is how few members hold
  it, separate from the tier.
- Not tested on the simulator: haptics, lock-screen rest alerts, HealthKit, real-device performance.
- Cleanup: scenario `clean` (6 sessions, 1 streak badge wiped), the QA routine deleted in the run, text size back to
  `large`. Two Cardio timer sessions saved during the run were removed by `clean`.
- No secret was printed.
