# Workouts — test catalogue

My workouts, the routine builder, the active workout, sets, the rest timer, finishing and history. Feature
spec: `docs/00-product/member-app-feature-notes.md` §4.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/workouts/`, **explore** means
exploratory testing by `qa-workouts`, and **phone** means a manual check on a real device.

Latest results are from `fix/mobile-rc-round@663cd1b5` (2026-12-28, BUG-0237 re-check on simulator C, "BUG-0237 re-check" in `runs/2026-12-24-mobile-final-c.md`, not merged) where marked "2026-12-28 BUG-0237 re-check"; before that, `fix/mobile-rc-round@c94e55c4` (2026-12-24, final check of the mobile fix round on simulator C, `runs/2026-12-24-mobile-final-c.md`, not merged) where marked "2026-12-24 final C"; before that, `fix/mobile-rc-round@a75597a4` (2026-12-24, second re-check on simulator C, `runs/2026-12-24-mobile-recheck-c2.md`, not merged) where marked "2026-12-24 recheck C2"; before that, `fix/mobile-rc-round@88c03d0e` (2026-12-24, re-check of the last mobile fixes on simulator C, `runs/2026-12-24-mobile-recheck-c.md`, not merged) where marked "2026-12-24 recheck C"; before that, `fix/mobile-rc-round@ae5524aa` (2026-12-24, AX5 sweep re-test on simulator C, `runs/2026-12-24-mobile-ax5-sweep-a.md`, not merged) where marked "2026-12-24 AX5 sweep"; before that, `fix/mobile-rc-round@5f35b385` (2026-12-23, re-test of the mobile RC fixes, Run 1 in `runs/2026-12-23-mobile-fixes-workouts.md`, not merged) where marked "2026-12-23 mobile fixes"; before that, `ux/round-1@4185c1b` (2026-12-11, UX round, Run 1 in `runs/2026-12-11-workouts.md`, not merged) where marked "2026-12-11 UX round"; before that, `fix/qa-round-3@d154133` (2026-12-11, regression pass in `runs/2026-12-11-regression.md`, not merged) where marked "2026-12-11 regression"; otherwise branch `fix/qa-round-2@e9e1911` (2026-12-10, run 4, not merged) for the checks run then, `fix/qa-round-2@e7e0bb2` (2026-12-10, run 2) for that run's other checks, and `fix/qa-round-2@0fdfa26` (2026-12-10, run 1) for the rest of that day's checks; then `develop@77e9f94` (2026-12-09); other rows are from `develop@c562c01` (2026-12-08) and branch `fix/workouts-qa-round-1` ("round 1").

## Builder (routines)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-B01 | Create a workout with two exercises from the picker and save it; it shows on Train | flow 01 | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-B02 | Picker: search, select, and the Add button stays above the keyboard | flow 01, explore | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-B03 | Empty or whitespace-only name is rejected | explore | pass |
| WK-B04 | Long name is capped at 80 characters and trimmed | explore | pass |
| WK-B05 | The same exercise can be added twice and shows as "Added" in the picker | explore | pass |
| WK-B06 | Drag to reorder | explore | pass |
| WK-B07 | Remove an exercise, then Undo restores it in its old position | explore | pass (BUG-0006 fixed, re-tested 77e9f94) |
| WK-B08 | Leaving with unsaved changes asks Keep editing / Discard | explore | pass |
| WK-B09 | Opening a saved workout shows every exercise as its own row | explore | pass (BUG-0005 fixed, re-tested 77e9f94) |
| WK-B10 | Delete a saved workout | flow 01/03 cleanup | pass (c94e55c4, 2026-12-24 final C): flow 01 at AX5 too, after the delete subflow centres "Delete workout" |
| WK-B11 | Drag reorder on a freshly opened saved workout keeps one row per exercise | explore | pass (77e9f94) |
| WK-B12 | Train empty states ("Build your first workout", "No sessions yet"): icons hidden from screen readers | explore | pass (BUG-0031 fixed on fix/qa-round-2, 0fdfa26) |
| WK-B13 | After adding exercises from the picker the keyboard stays closed and the list is visible | explore | pass (BUG-0191 fixed, 5f35b385, 2026-12-23 mobile fixes) |
| WK-B14 | Exercise picker at AX5: Close reachable, chips readable, names wrap in full | explore | pass (a75597a4, 2026-12-24 recheck C2): title, search and chips readable, names wrap in full at AX5 |
| WK-B15 | Builder and routine editor at AX5: names wrap at word boundaries; rest and Sets chips, Add exercises, Delete workout and Save workout reachable; the routine card on Train shows its Start button under the text | explore | pass (c94e55c4, 2026-12-24 final C): Delete workout whole above the Save workout bar when the editor is scrolled to the end |
| WK-B16 | Exercise picker at AX5: a selected row's pick-order number shows in full in its check circle | explore | pass (a75597a4, 2026-12-24 recheck C2): the "1" in full in its circle at AX5 |

## Active workout and sets

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-A01 | Start a saved workout from its editor | flow 02 | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-A02 | Start an empty workout from the Start workout sheet | flow 04 | pass (c94e55c4, 2026-12-24 final C) |
| WK-A03 | Log weight and reps, tick the set | flow 02 | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-A04 | Add a set (becomes set 4) | flow 02 | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-A05 | Swipe to delete a set; sets renumber | explore | pass (5f35b385, 2026-12-23 mobile fixes): swipe-delete Set 3, then Add set |
| WK-A06 | Limits: weight 1000 kg, reps 1000, seconds 36000 | explore | pass |
| WK-A07 | Time mode (Plank) logs seconds | explore | pass |
| WK-A08 | Typing 0 reps is never replaced by last time's value; ticking it is refused | explore | pass (5f35b385, 2026-12-23 mobile fixes): 0 reps then Done set ticks nothing |
| WK-A09 | Weights with 2 decimals show the same in the set row, history and totals | explore | pass (BUG-0009 fixed, re-tested 77e9f94) |
| WK-A10 | Workout options sheet: Reorder and Discard (VoiceOver labels) | flow 04, explore | pass (a75597a4, 2026-12-24 recheck C2): Discard in flow 04 and the spot-checks; Reorder at the default size and at AX5 |
| WK-A11 | Exercise options sheet and routine exercise settings sheet open | explore | pass |
| WK-A12 | Discard an empty workout; nothing is saved | flow 04 | pass (c94e55c4, 2026-12-24 final C) |
| WK-A13 | The next set's greyed-out value never offers 0 | explore | pass (77e9f94) |
| WK-A14 | A ticked set left with no reps or seconds when its edit ends is un-ticked (retyping through 0 doesn't un-tick) | explore | pass (round 1) |
| WK-A15 | Time mode: 0 seconds can't be ticked; a ticked set edited to 0 seconds un-ticks | explore | pass (77e9f94) |
| WK-A16 | The keyboard bar's "Done set" ticks the set being edited, with its typed values | flow 05, explore | pass (c94e55c4, 2026-12-24 final C) |
| WK-A17 | Active workout at AX5: set table headers and Last readable; set rows reachable above Finish workout | explore | pass (c94e55c4, 2026-12-24 final C): header, set table and keyboard bar whole at AX5 after the dock change |
| WK-A18 | Start workout sheet at AX5: option titles and subtitles wrap in full; the sheet scrolls | explore | pass (sheet scrolls to Empty workout, 5f35b385, 2026-12-23 mobile fixes) |
| WK-A19 | Keyboard bar: + and − change only their own field (kg by 2.5, reps by 1); Next moves from kg to reps | flow 05, explore | pass (c94e55c4, 2026-12-24 final C) |
| WK-A20 | Keyboard bar after deleting a set, adding a set and adding another exercise: Done set on a later set ticks that set; Finish saves the edited sets with no "isn't ticked" prompt | explore | pass (5f35b385, 2026-12-23 mobile fixes) |
| WK-A21 | Active workout at AX5: set numbers, Add set and Add exercises labels readable; reorder mode's Done on screen and exercise names told apart | explore | pass (a75597a4, 2026-12-24 recheck C2): set numbers, Add set and reorder mode (Done on screen, full names) unchanged at AX5 |
| WK-A22 | Timer only workout at AX5: type list, timer ring and completion screen fit; the elapsed time stays on one line inside the ring | explore | pass (BUG-0221 fixed, 88c03d0e, 2026-12-24 recheck C): "00:00" on one line inside the ring from the first frame, 2 of 2 |

## Rest timer

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-R01 | Ticking a set starts rest | flow 02 | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-R02 | +15 / −15; −15 past zero ends rest | flow 02, explore | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) (+15 in flow 02; +15 / −15 at AX5, WK-R07) |
| WK-R03 | Skip rest | flow 02 | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-R04 | Finish while rest is running | explore | pass |
| WK-R05 | Lock-screen "Rest over" notification | phone | not tested (simulator) |
| WK-R06 | Haptic when rest ends | phone | not tested (simulator) |
| WK-R07 | Rest timer bar at AX5: the countdown fits its ring and −15 / +15 show in full | explore | pass (BUG-0237 fixed in 30f4631b; 663cd1b5, 2026-12-28 BUG-0237 re-check): the countdown whole in its ring on one line, −15 / +15 whole, the buttons work, the ring reads "Rest, 1 minute 18 seconds left", 2 of 2 with a relaunch; unchanged at the default size |

## Finish and save

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-F01 | Unticked sets ask "Finish workout?" before saving | flow 02 | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-F02 | Nothing ticked asks "Nothing logged yet" | explore | pass (5f35b385, 2026-12-23 mobile fixes): seen at AX5 when a covered tap hit Finish |
| WK-F03 | Summary appears; Done lands on Train | flow 02 | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-F04 | Server doesn't respond: save fails with Retry / Keep editing / Discard after about 20 s | explore | pass (BUG-0008 fixed, re-tested 77e9f94) |
| WK-F05 | Server fully down (connection refused): error state and Retry | explore | not tested (77e9f94: shared local API not stopped) |
| WK-F06 | Retry after a failed save saves once (no duplicate) | explore | pass (77e9f94, history 3 → 4) |
| WK-F10 | Keep editing after a failed save, then Finish again, saves once | explore | pass (77e9f94) |
| WK-F11 | Discard workout from the save error state saves nothing, even when the server then resumes | explore | pass (77e9f94) |
| WK-F07 | Overload celebration on a set that beats last time | explore | pass |
| WK-F09 | A token refresh that times out keeps the member signed in and the save retryable | explore | not tested (code review only) |
| WK-F08 | Health sync on save | phone | not tested (simulator, HealthKit declined) |
| WK-F12 | Workout summary at AX5: the stat tiles stack with whole words and Done is reachable (the summary scrolls or Done stays on screen) | explore | pass (c94e55c4, 2026-12-24 final C): summary scrolls to Done at AX5; Done lands on Train |

## History

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-H01 | New session shows in Workout history with its exercises, sets and units | flow 03, explore | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-H02 | Session detail opens | flow 03 | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-H03 | History and calendar day sheet counts match | explore | pass |
| WK-H04 | VoiceOver labels read durations correctly ("1 minute") | explore | pass in history and calendar day sheet (BUG-0010 fixed, re-tested 77e9f94) |
| WK-H05 | Load more (more than 20 sessions) | explore | not tested (0fdfa26: member had 1 session) |
| WK-H06 | Calendar day sheet shows session times in the same format as Workout history | explore | pass (BUG-0030 fixed on fix/qa-round-2, 0fdfa26) |
| WK-H07 | Workout history back button and session detail icons are labelled or hidden for screen readers | explore | pass (BUG-0029 fixed on fix/qa-round-2, 0fdfa26) |
| WK-H08 | Session detail shows the date and start–end times in the same format as history | explore | pass (4185c1b, 2026-12-11 UX round: "Today · 8:10 AM – 8:15 AM") |
| WK-H09 | Workout history summary strip and Train's All time card: each tile or row reads as one labelled element ("Sessions: 5", "Total sessions: 5") | flow 03, explore | pass (663cd1b5, 2026-12-28 BUG-0237 re-check) |
| WK-H10 | Workout history and session detail at AX5: rows, date headers and set rows whole; summary strip and stat tiles wrap labels at word boundaries | explore | pass (BUG-0218 fixed, 88c03d0e, 2026-12-24 recheck C): Sessions / Total min / Avg min and Minutes / Exercises / Sets stacked with whole words, 2 of 2 |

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
| WK-O18 | Train at AX5: stat tiles stacked with whole words, Start workout icon whole, Leaderboard and deload rows in full, All time values under their labels | explore | pass (c94e55c4, 2026-12-24 final C): Train whole at AX5 after the dock change |
| WK-O19 | Leaderboard at AX5: title and tabs wrap at word boundaries; + doesn't cover text | explore | pass (c94e55c4, 2026-12-24 final C): Leaderboard whole at AX5 after the dock change |
| WK-O20 | New-badge popup at AX5: Equip and Later reachable | explore | pass (BUG-0207 fixed, ae5524aa, 2026-12-24 AX5 sweep, overload-silver-ready): the card scrolls; Later (run 1) and Equip (run 2) close it, and it does not come back after a relaunch |
| WK-O21 | Picker, active workout, Train, Leaderboard and Badges at the default text size look as before the AX5 fixes | explore | pass (a75597a4, 2026-12-24 recheck C2): Train, active workout, picker, reorder, Leaderboard, Badges and the summary match the recheck C default screenshots (two medals lost their legendary flames: rarity data, not layout) |
| WK-O22 | Train Recent sessions at AX5: title and date whole, duration under them, "View all" under the heading | explore | pass (BUG-0204 fixed, ae5524aa, 2026-12-24 AX5 sweep, overload-silver-ready) |
| WK-O23 | Train Deload week row at AX5: title and subtitle in full | explore | pass (BUG-0220 fixed, a75597a4, 2026-12-24 recheck C2): "Plan a lighter / week" in full on 8 of 8 launches over 2 runs |
| WK-O24 | Submit PR at AX5: Cancel and Submit on screen; labels and fields fit; Camera and Gallery reachable | explore | pass (ae5524aa, 2026-12-24 AX5 sweep) |
| WK-O25 | Two-line row subtitles at AX5 wrap in full: Train's Leaderboard and Progress calendar rows, the Progress calendar screen, and Chat's Announcements, General and Browse channels rows | explore | pass (a75597a4, 2026-12-24 recheck C2), 2 of 2 |
| WK-O26 | Member dock at AX5: Home, Train, Check in, Chat and Me whole at the fixed small size; the Check in dot fits | explore | pass (c94e55c4, 2026-12-24 final C): all five tabs, checked in by staff |

## UX round 1 (2026-12-11)

Checks added for the UX round (`docs/progress/2026-12-11-design.md`).

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WK-U01 | Train stats: "Workouts this week" as N of M, "Minutes this week", "Overload streak" in weeks; labels read as one element each | explore | pass (4185c1b, 2026-12-11 UX round: "1 of 4", "2 of 4"; streak 0, and 4 weeks after overload-badges flow 01) |
| WK-U02 | Train rows (Leaderboard, Progress calendar, recent sessions, deload) share the tile-and-chevron row; Workout history and the day sheet use it too | explore | pass (4185c1b, 2026-12-11 UX round) |
| WK-U03 | Exercise picker: chips run Chest, Lats, Middle back, Lower back, Shoulders, … and are 44 pt; rows show the detailed muscle ("Front delts · Dumbbell") | explore | pass (4185c1b, 2026-12-11 UX round) |
| WK-U04 | Rest timer: "Alerts are off" note shows once (first rest after sign-in), then a labelled bell-off button next to "Rest" | explore | pass (4185c1b, 2026-12-11 UX round) |
| WK-U05 | Summary and session detail show volume with a thousands separator ("1,040") | explore | pass (4185c1b, 2026-12-11 UX round: 20×10 + 20×10 + 64×10) |
| WK-U06 | Home "This week" card: tapping a trained day opens the calendar's Workouts tab, an untrained day the Nutrition tab, each with the day outlined; tapping the card opens Workouts when trained today | explore | pass (4185c1b, 2026-12-11 UX round) |
| WK-U07 | Home "This week" card: the training-day dot is readable in light mode | explore | fail (BUG-0111) |
| WK-U08 | Home weigh-in row: labels "Weight, …" and "Time for your weekly weigh-in"; the sheet is unchanged | explore | pass (4185c1b, 2026-12-11 UX round) |
| WK-U09 | Home, Train, Workout history, picker, active workout and calendar in light mode and at XXL text (after a relaunch) | explore | pass (4185c1b, 2026-12-11 UX round), except BUG-0111; changing the text size while the app is open leaves stale layout (BUG-0110) |

