# Workouts test runs — 2026-12-23 (mobile fixes)

## Run 1: re-test of the mobile RC fixes

- **Build:** `fix/mobile-rc-round@5f35b385` (not merged). Testing started on `f79abed6`; the only commit added during the
  run (`5f35b385`) changes the Home Today card, not workouts. Metro on 9005 from the `mobile-fixes` worktree; the API on
  9001 runs develop.
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (UDID 85FFD9D4…; another QA agent used the other simulator)
- **Who:** `qa-workouts` agent, 2026-12-23 from 21:00 local time

Credentials came from `db/qa/with-fixture-env.sh`. Every Maestro command passed `--udid` and ran under a time limit.
Screen-reader checks used `maestro hierarchy`, not VoiceOver. AX5 is `content_size accessibility-extra-extra-extra-large`
with a relaunch; the simulator was set back to `large` afterwards.

Fixes under test: BUG-0187 (keyboard bar's Done set), BUG-0188 (picker at AX5), BUG-0189 (active workout at AX5),
BUG-0190 (summary strip labels), BUG-0191 (builder keyboard) and BUG-0193 (Train at AX5, with the shared `ListRow`
change). Each was re-tested twice with the developer's verify steps.

### Scripted flows

| Flow | Result |
|------|--------|
| 01-create-routine | pass |
| 02-log-sets-and-finish | pass |
| 03-history | pass, after a selector fix (below) |
| 04-empty-workout-discard | pass |
| 05-keyboard-done-set (new) | pass |

The first run stopped at 03: it asserted a bare "Sessions", and the BUG-0190 fix makes each summary tile one element,
"Sessions: N". The flow now asserts `Sessions: [0-9]+`. The rerun passed 4/4, and the final run with the new flow passed
5/5.

`05-keyboard-done-set` logs three sets with the keyboard bar only (Next, Done set, + and −), never the tick buttons:
Set 1 50 kg × 5, Set 2 with kg left empty (takes 50) × 6, Set 3 refused at 0 reps, then + twice on reps and − on kg
(47.5 × 2). It finishes with no prompt and checks the saved rows in session detail ("Set 1: 50 kg × 5" and so on).

### Fix re-tests

| Check | Result |
|-------|--------|
| BUG-0187: Set 1 kg 50 (bar shows Next), reps 5, Done set → Set 1 ticks as 50 × 5, rest starts, Sets 2 and 3 unticked | pass (2 of 2, plus flow 05) |
| BUG-0187: Set 1 kg empty, reps 6, Done set → Set 1 ticks with its own greyed-out kg | pass (40 × 6, from last time's 40 × 8; "– × 6" only without history) |
| BUG-0187: reps 0 then Done set → nothing ticks, reps stays focused | pass (haptic not checkable) |
| BUG-0187: + and − on each bar change only that field | pass (kg 40 → 42.5 → 45 → 42.5; reps 0 → 1 → 2) |
| BUG-0187: delete a set, add a set, add Barbell Squat, Done set on later sets | pass (2 of 2) |
| BUG-0187: Finish saves the edited sets with no "isn't ticked" prompt | pass (session detail 40×6, 42.5×2, 45×7; 60×5/4/3; volume 1,360) |
| BUG-0188: picker at AX5, "barbell bench": Close visible and works | pass |
| BUG-0188: chips not clipped; names wrap in full; Add button has no icon | pass |
| BUG-0188: picker usable at AX5 | fail (BUG-0188, kept open): title breaks "Add / exercise / s"; with a selection only about two lines of list show |
| BUG-0189: headers whole words, Last "52.5 × 5", strip scrolls away, Finish has no icon and stays pinned, reorder works | pass (about 3 set rows fit) |
| BUG-0189 area: set numbers, Add set / Add exercises labels, reorder mode at AX5 | fail (BUG-0206) |
| BUG-0190: history strip "Sessions: 5", "Total minutes: 10", "Average minutes: 2"; Train All time "Total sessions: 5" etc. | pass (2 of 2) |
| BUG-0191: name typed with the keyboard up, add Barbell Squat → keyboard closed on the builder | pass (2 of 2) |
| BUG-0193 (`overload-silver-ready`): tiles stacked with whole words, Start workout icon whole, deload row in full, All time values under labels | pass |
| BUG-0193: Leaderboard row and Start workout card title in full | fail (BUG-0193, kept open): "Leaderbo / ard", "Start / worko / ut" |
| Train Recent sessions rows at AX5 | fail (BUG-0204, existing; notes added) |
| Leaderboard screen at AX5 | fail (BUG-0208) |
| Default text size: picker, active workout, Train, Leaderboard unchanged | pass |

### Bugs found

- BUG-0206 (medium): active workout at AX5, set numbers and the Add set / Add exercises labels are clipped; reorder
  mode's Done is past the right edge and every exercise reads "Barb…".
- BUG-0207 (high, overload-badges): the new-badge popup at AX5 can't be scrolled or closed (Equip and Later are below the
  screen) and comes back after a relaunch.
- BUG-0208 (low): Leaderboard at AX5, the title and the Rankings tab break mid-word and + covers the empty-state text.

Board updates: BUG-0187, BUG-0189, BUG-0190 and BUG-0191 set to fixed; BUG-0188 and BUG-0193 kept open with notes;
BUG-0204 (filed by `qa-nutrition-calendar` during this re-test) got a confirming note.

### Not testable on the simulator

Haptics (the Done set error haptic), the lock-screen rest notification, HealthKit, the camera, real-device performance
and r2.dev media. The save-failure checks (stopping the API) weren't run, because the shared API must not be stopped.

### Notes

- `maestro hierarchy` sometimes read the other agent's simulator (it showed a Badges and a Nutrition screen that weren't
  on 85FFD9D4), even with `--udid`. Hierarchy dumps were only used when they matched a `simctl io` screenshot of this
  simulator.
- Maestro can't read a tick's checked state on iOS (`checked:` matches both ways), so flow 05 checks the header count
  and the saved session instead.
- At AX5 a `tapOn: "Add exercises"` hit Finish workout once: the element sat behind the pinned footer mid-scroll and
  Maestro still counted it as visible. Scrolling to the end first works. A test limit, not an app bug.
- Seeding `overload-silver-ready` awarded Level Up; at AX5 its popup blocked the app (BUG-0207). It was closed at the
  default size to carry on.
- Data: the re-tests saved four sessions on purpose and the flows saved theirs; scenario `clean` removed them all at the
  end. Builder test routines were discarded unsaved.
- No secret was printed.
