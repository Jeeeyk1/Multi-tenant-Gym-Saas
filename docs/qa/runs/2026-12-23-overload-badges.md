# Overload, deload weeks and badges test runs — 2026-12-23

## Run 1: release-candidate regression

- **Build:** `qa/rc-2026-12-23@f0eaf9e` (develop at f0eaf9e; Metro on 9005 and the API on 9001 from this checkout)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (UDID 85FFD9D4…; the chat/community agent used the other simulator)
- **Who:** `qa-overload-badges` agent, 2026-12-23 from 02:05 local time; resumed at 16:58 after the machine restarted

Credentials came from `db/qa/with-fixture-env.sh`. Every Maestro command passed `--udid` and ran under a time limit.
Screen-reader checks used `maestro hierarchy`, not VoiceOver. The celebration closes after 2.5 s, and Maestro waits
for the screen to settle (the rest timer keeps it busy) before its next command, so celebrations were caught with
`simctl` screenshots every ~0.4 s during the ticks. AX5 is `content_size accessibility-extra-extra-extra-large`; the
simulator was set back to `large` afterwards.

Changes since the last run (2026-12-11) in this area: the API's workout calendar returns `overloadWeekStreak`
(453246f), and Home's This week line shows "overload streak N weeks" (83b7c4a). The calendar legend's deload swatch
was fixed (BUG-0113), and shared components were reworked for large text.

### Scripted flows

| Flow | Scenario | Result |
|------|----------|--------|
| 01-silver-streak | overload-silver-ready | pass (twice: the first run's result line was hidden by Maestro's update notice) |

No flow changes were needed.

### Exploratory checks

| Check | Scenario | Result |
|-------|----------|--------|
| Volume only: 40×8, 40×8, 40×9 celebrates on the third tick, "+40 kg volume" | overload-bronze-ready | pass |
| Weight only: squat 62.5×8 vs 60×8 celebrates "New best: 62.5 kg" | overload-bronze-ready (second workout) | pass |
| A heavier weight with fewer reps (47.5×1 vs 45×8) doesn't celebrate | overload-bronze-ready | pass |
| Editing a ticked set to beat last time celebrates ("New best: 47.5 kg") | overload-bronze-ready | pass |
| Equal to last time (squat 3×60×8): no celebration, not on the summary | overload-bronze-ready | pass |
| First-time exercise (Hammer Curls): no celebration; "New baseline" on the summary and in history | overload-bronze-ready | pass |
| Once per exercise: bench 45×8 after the volume celebration doesn't celebrate again | overload-bronze-ready | pass |
| Summary and history: "Beat last time · New best …" lines, totals (4,240 kg; 880 kg) | overload-bronze-ready | pass |
| A week where one muscle didn't improve doesn't count (streak 0, no badge) | overload-bronze-ready | pass |
| A first-time muscle (biceps) is skipped; Level Up awarded once chest and quads improve | overload-bronze-ready | pass |
| New-badge popup Equip fills the Strength slot; the sheet's Unequip, then "Equip in Strength" | overload-bronze-ready | pass |
| Badges grid: earned, locked and progress ("Momentum, locked, 1 of 4 weeks") | overload-bronze-ready | pass |
| Train and Home streak "1 week" right after the save, without relaunching | overload-bronze-ready | pass |
| Home "Nothing logged yet · overload streak 2 weeks" before training (deload pauses, the week in progress doesn't break) | overload-deload-pause | pass |
| Deload pause: beating both makes 3 weeks on Train and Home | overload-deload-pause | pass |
| Calendar: deload band Dec 7–13, beat-last-time marks, legend | overload-deload-pause | pass |
| Deload limit on Train: "Next deload available from January 4" | overload-deload-pause | pass |
| Mark last week (confirmation, "Mark it") awards Level Up; Home updates to "overload streak 1 week" | deload-unlocks-bronze | pass |
| After marking last week: "Last week was a deload week. Next deload available from January 11" | deload-unlocks-bronze | pass |
| Mark this week, then Undo returns the two mark buttons | clean | pass |
| A missed week resets: 1 week before, 2 after; Level Up kept | overload-broken | pass |
| Gold: Relentless awarded; Home "overload streak 8 weeks" | overload-gold-ready | pass |
| On Target (Bronze) on logging a meal, shown when back on Home | nutrition-bronze-ready | pass |
| Dialed In (Silver), with On Target earned; one popup | nutrition-silver-ready | pass |
| A month below 75% of weeks: no badge | nutrition-almost | pass |
| AX5: Home This week line with the streak wraps cleanly | overload-silver-ready | pass |
| AX5: Train stats, deload row, All time | overload-silver-ready | fail (BUG-0193) |
| AX5: Badges grid and equipped row | overload-silver-ready | fail (BUG-0194) |
| Earned nutrition badges kept after a missed month | — | not tested (no scenario; each scenario wipes the badges) |
| Streak longer than 16 weeks (the API's lookback) | — | not tested (no scenario) |

### Bugs found

- BUG-0193 (medium): Train at AX5: stat tiles break mid-word, the deload row title is cut to "Deload…", and the All
  time values run off the right edge.
- BUG-0194 (medium): Badges screen at AX5: the three-across grid breaks or cuts category and badge names.

### Notes

- The run was interrupted by a machine restart; afterwards `overload-bronze-ready` was re-seeded to clear the
  half-finished workout.
- Two "QA OB meal" Quick add meals were logged for the nutrition badges; both were deleted.
- The popup heading says "New legendary badge" for Bronze tiers because only the fixture member holds them
  (rarity is by share of members). This is by design.
- A Metro "Refreshing…" banner appeared once mid-workout (Fast Refresh); it isn't an app issue.
- At AX5 the gym code field is below the fold, so `subflows/sign-in.yaml` fails at that size; sign in at the default
  size first, then change the text size.
- The member was put back on scenario `clean` at the end, and the simulator's text size back on `large`.
