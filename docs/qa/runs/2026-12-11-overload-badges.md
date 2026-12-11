# Overload, deload weeks and badges test runs — 2026-12-11

## Run 1: UX round 1

- **Build:** `ux/round-1@4185c1b` (not merged; Metro on 9005 from this worktree, API on 9001)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (UDID 85FFD9D4…; a second agent used the other simulator)
- **Who:** QA agent covering workouts, overload-badges, nutrition-calendar and ai-coach, 2026-12-11 from 07:45 Manila time

### Scripted flows

| Flow | Scenario | Result |
|------|----------|--------|
| 01-silver-streak | overload-silver-ready | pass |

No flow changes were needed.

### UX round checks

| Check | Scenario | Result |
|-------|----------|--------|
| Train "Overload streak: 4 weeks" after Momentum | overload-silver-ready + flow 01 | pass |
| Calendar Workouts tab: beat-last-time marks (Nov 18, Nov 25, Dec 2, Dec 11), labels "…, beat last time" | overload-silver-ready + flow 01 | pass |
| Mark last week from the compact row: confirmation "Mark last week as a deload week?", then "Last week was a deload week. Next deload available from December 28" | overload-silver-ready | pass |
| Calendar deload band, labels "December 1, deload week"; legend "trained, deload week, beat last time" | overload-silver-ready | pass in dark; light: legend swatch (BUG-0113) |
| Deload limit on the row: "Next deload available from December 21" | deload-recent | pass |
| Mark this week / Undo from the row | clean | pass (in the workouts run) |
| Badges screen in light mode | overload-silver-ready | pass |

### Bugs found

- BUG-0113 (low): light mode, the calendar legend's Deload week swatch is the page colour.

### Notes

- The member was put back on scenario `clean` at the end of the run.
