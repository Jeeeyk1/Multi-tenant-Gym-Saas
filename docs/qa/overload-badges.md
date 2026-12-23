# Overload, deload weeks and badges — test catalogue

Progressive overload, deload weeks, the Badges screen and the overload and nutrition streak badges. Feature spec:
`docs/00-product/member-app-feature-notes.md` §4 (Progressive overload, Deload weeks) and §5 (Badges).

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/overload-badges/`, **explore**
means exploratory testing by `qa-overload-badges`, and **phone** means a manual check on a real device. Scenarios
are in `db/qa/`.

Rows marked "2026-12-24 AX5 sweep" are from `fix/mobile-rc-round@ae5524aa` (2026-12-24, AX5 sweep re-test in `runs/2026-12-24-mobile-ax5-sweep-a.md`, run by `qa-workouts`, not merged; scenario overload-silver-ready). Rows marked "2026-12-23" are from `fix/mobile-rc-round@f79abed6` (2026-12-23, mobile fixes re-test in `runs/2026-12-23-mobile-fixes-nutrition-me.md`, not merged; the fixture's own badges, no scenario). Otherwise, latest results are from `ux/round-1@4185c1b` (2026-12-11, UX round, Run 1 in `runs/2026-12-11-overload-badges.md`, not merged) where marked "2026-12-11 UX round"; before that, `fix/qa-round-3@d154133` (2026-12-11, regression pass in `runs/2026-12-11-regression.md`, not merged) where marked "2026-12-11 regression"; otherwise `develop@77e9f94` (2026-12-09, re-test run 1) where marked "2026-12-09"; the rest are from
`test/qa-overload-badges@c011625` with uncommitted QA setup (2026-12-08, run 2).

## Progressive overload

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-O01 | Beating last time by weight shows "Beat last time · New best" on the summary | flow 01 (overload-silver-ready) | pass (ae5524aa, 2026-12-24 AX5 sweep, flow 01 at the default size) |
| OB-O02 | Beating by volume only (more reps, same weight) | explore (overload-bronze-ready) | pass |
| OB-O03 | Equal to last time: no celebration, no "Beat last time" | explore (overload-bronze-ready) | pass |
| OB-O04 | First time doing an exercise: baseline, no celebration | explore (overload-bronze-ready) | pass |
| OB-O05 | Celebration once per exercise per workout | explore (overload-bronze-ready) | pass |
| OB-O06 | History notes ("Beat last time …", "First time") | explore (overload-bronze-ready) | pass |
| OB-O07 | Celebration on a heavier set shows "Great job!" with the gain ("New best: 42.5 kg") | explore (overload-bronze-ready) | pass |
| OB-O08 | Summary lists improved exercises and a "New baseline …" line; totals correct | explore (overload-bronze-ready) | pass |

## Deload weeks

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-D01 | Mark this week and last week from Train; Undo | explore (overload-bronze-ready) | pass (2026-12-09) |
| OB-D02 | 1 every 4 weeks: marking is refused with a clear message | explore (deload-recent) | pass (2026-12-09) |
| OB-D03 | Deload weeks show on the progress calendar | explore | pass |
| OB-D04 | A deload week pauses the overload streak | explore (overload-deload-pause) | pass |
| OB-D05 | A mark the API refuses (deload added elsewhere) shows the limit message and refreshes the card | explore (clean + DB deload) | pass |
| OB-D06 | Marking last week as a deload week can complete a streak and award its badge | explore (deload-unlocks-bronze) | pass (2026-12-09) |
| OB-D07 | Train around the deload card (empty states) and the Me Membership card read without icon glyphs | explore (deload-recent) | fail (BUG-0031, 2026-12-09) |

## Overload streak badges

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-S01 | Level Up (Bronze) after 1 qualifying week | explore (overload-bronze-ready) | pass (2026-12-09, via deload-unlocks-bronze) |
| OB-S02 | Momentum (Silver) after 4 weeks in a row; Level Up kept | flow 01 (overload-silver-ready) | pass (ae5524aa, 2026-12-24 AX5 sweep, flow 01 at the default size) |
| OB-S03 | Gold after 8 weeks in a row | explore (overload-gold-ready) | pass |
| OB-S04 | A missed week resets the streak; earned badges are kept | explore (overload-broken) | pass |
| OB-S05 | A week counts only if every trained muscle group improved | explore (overload-partial) | pass |
| OB-S06 | A badge earned by saving a workout is shown on Train after Done (not over the summary) | flow 01 | pass (ae5524aa, 2026-12-24 AX5 sweep, flow 01 at the default size) |
| OB-S07 | A muscle trained for the first time is skipped; the week still counts | explore (overload-bronze-ready) | pass |

## Nutrition streak badges

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-N01 | On Target (Bronze) after a consistent month, on logging a meal | explore (nutrition-bronze-ready) | pass (2026-12-09) |
| OB-N02 | Dialed In (Silver) after 3 consistent months | explore (nutrition-silver-ready) | pass (2026-12-09) |
| OB-N03 | A month below 75% of weeks doesn't count | explore (nutrition-almost) | pass |
| OB-N04 | A badge earned by logging a meal is shown once the member is back on a tab | explore (nutrition-bronze-ready) | pass (2026-12-09; BUG-0014 fixed) |
| OB-N05 | A month on the calorie target (±10%) earns the badge, whatever the protein | explore (nutrition-bronze-ready + DB-lowered protein) | fail (BUG-0015, 2026-12-09) |
| OB-N06 | 5-week month: 4 good weeks count, 3 don't (75%; spec says "3 of 4") | explore (nutrition-almost + DB-added weeks) | pass (spec question) |
| OB-N07 | Earned nutrition badges are kept after a missed month | explore | not tested yet |

## Badges screen

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-B01 | Earned and locked badges, tiers shown | explore | pass (4185c1b, 2026-12-11 UX round: light mode, earned and locked tiers, progress bars) |
| OB-B02 | Badge detail sheet opens | explore | pass (2026-12-09) |
| OB-B03 | Equip one badge per category | explore | pass (2026-12-09) |
| OB-B04 | New-badge popup: Equip and Later | flow 01, explore | pass (ae5524aa, 2026-12-24 AX5 sweep: Later in flow 01 at the default size; Later and Equip at AX5) |
| OB-B05 | Badge detail sheet and grid are read cleanly by VoiceOver (no stray glyphs) | explore | pass in the accessibility tree (2026-12-09; BUG-0016 fixed); not checked by ear |
| OB-B06 | Badge detail sheet, grid and popup: medal artwork clear of the text | explore | pass (2026-12-09; BUG-0017 fixed) |
| OB-B07 | Equip from the new-badge popup fills the category slot; the equipped badge's sheet offers Unequip | explore (overload-silver-ready) | pass (2026-12-09) |
| OB-B08 | Badges screen at AX5: Equipped and category badges one per row with full names and progress; empty slot reads "Tap a badge below"; tapping opens the detail; three across at the default size | explore | pass (BUG-0194 fixed; f79abed6, 2026-12-23) |
| OB-B09 | Badge detail sheet at AX5: every line fits, including Your progress | explore | pass (BUG-0205 fixed; ae5524aa, 2026-12-24 AX5 sweep: Momentum "3 of 4 weeks" and Half-Year "2 of 6 months" under Your progress) |
| OB-B10 | New-badge popup at AX5: the card scrolls, Equip and Later can be reached, and it does not come back after closing and relaunching | explore (overload-silver-ready) | pass (BUG-0207 fixed; ae5524aa, 2026-12-24 AX5 sweep) |

## UX round 1 (2026-12-11)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-U01 | Compact deload row: "Deload week · Plan a lighter week" opens to the two mark buttons (labelled "Hide deload options", expanded) | explore | pass (4185c1b, 2026-12-11 UX round) |
| OB-U02 | Mark this week from the row: "This week is a deload week" with Undo; Undo returns the row | explore | pass (4185c1b, 2026-12-11 UX round) |
| OB-U03 | Mark last week from the row: confirmation, then "Last week was a deload week. Next deload available from …" (date 4 weeks on) | explore (overload-silver-ready) | pass (4185c1b, 2026-12-11 UX round: Dec 28) |
| OB-U04 | Deload limit on the row: "Next deload available from …" | explore (deload-recent) | pass (4185c1b, 2026-12-11 UX round: Dec 21) |
| OB-U05 | Train's Overload streak stat matches the badge streak | flow 01 + explore (overload-silver-ready) | pass (4185c1b, 2026-12-11 UX round: "4 weeks" after Momentum) |
| OB-U06 | Calendar Workouts tab: trained days with an accent edge, beat-last-time mark, deload band; legend matches; dark and light | explore | pass in dark; light: the Deload week legend swatch barely shows (BUG-0113) |

