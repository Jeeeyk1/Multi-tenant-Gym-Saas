# Overload, deload weeks and badges — test catalogue

Progressive overload, deload weeks, the Badges screen and the overload and nutrition streak badges. Feature spec:
`docs/00-product/member-app-feature-notes.md` §4 (Progressive overload, Deload weeks) and §5 (Badges).

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/overload-badges/`, **explore**
means exploratory testing by `qa-overload-badges`, and **phone** means a manual check on a real device. Scenarios
are in `db/qa/`.

Latest results are from `qa/rc-2026-12-23@f0eaf9e` (2026-12-23, release-candidate regression, Run 1 in `runs/2026-12-23-overload-badges.md`) where marked "2026-12-23 RC"; before that, `ux/round-1@4185c1b` (2026-12-11, UX round, Run 1 in `runs/2026-12-11-overload-badges.md`, not merged) where marked "2026-12-11 UX round"; before that, `fix/qa-round-3@d154133` (2026-12-11, regression pass in `runs/2026-12-11-regression.md`, not merged) where marked "2026-12-11 regression"; otherwise `develop@77e9f94` (2026-12-09, re-test run 1) where marked "2026-12-09"; the rest are from
`test/qa-overload-badges@c011625` with uncommitted QA setup (2026-12-08, run 2).

## Progressive overload

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-O01 | Beating last time by weight shows "Beat last time · New best" on the summary | flow 01 (overload-silver-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-O02 | Beating by volume only (more reps, same weight) | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-O03 | Equal to last time: no celebration, no "Beat last time" | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-O04 | First time doing an exercise: baseline, no celebration | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-O05 | Celebration once per exercise per workout | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-O06 | History notes ("Beat last time …", "First time") | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-O07 | Celebration on a heavier set shows "Great job!" with the gain ("New best: 42.5 kg") | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-O08 | Summary lists improved exercises and a "New baseline …" line; totals correct | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-O09 | Editing a ticked set so it beats last time celebrates | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-O10 | A heavier weight with fewer reps than last time's top set doesn't count as a weight win | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |

## Deload weeks

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-D01 | Mark this week and last week from Train; Undo | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-D02 | 1 every 4 weeks: marking is refused with a clear message | explore (deload-recent) | pass (f0eaf9e, 2026-12-23 RC, via deload-pause and deload-unlocks-bronze rows) |
| OB-D03 | Deload weeks show on the progress calendar | explore | pass (f0eaf9e, 2026-12-23 RC) |
| OB-D04 | A deload week pauses the overload streak | explore (overload-deload-pause) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-D05 | A mark the API refuses (deload added elsewhere) shows the limit message and refreshes the card | explore (clean + DB deload) | pass |
| OB-D06 | Marking last week as a deload week can complete a streak and award its badge | explore (deload-unlocks-bronze) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-D07 | Train around the deload card (empty states) and the Me Membership card read without icon glyphs | explore (deload-recent) | fail (BUG-0031, 2026-12-09) |

## Overload streak badges

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-S01 | Level Up (Bronze) after 1 qualifying week | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-S02 | Momentum (Silver) after 4 weeks in a row; Level Up kept | flow 01 (overload-silver-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-S03 | Gold after 8 weeks in a row | explore (overload-gold-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-S04 | A missed week resets the streak; earned badges are kept | explore (overload-broken) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-S05 | A week counts only if every trained muscle group improved | explore (overload-partial) | pass (f0eaf9e, 2026-12-23 RC, chest improved, quads equal) |
| OB-S06 | A badge earned by saving a workout is shown on Train after Done (not over the summary) | flow 01 | pass (f0eaf9e, 2026-12-23 RC) |
| OB-S07 | A muscle trained for the first time is skipped; the week still counts | explore (overload-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |

## Nutrition streak badges

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-N01 | On Target (Bronze) after a consistent month, on logging a meal | explore (nutrition-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-N02 | Dialed In (Silver) after 3 consistent months | explore (nutrition-silver-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-N03 | A month below 75% of weeks doesn't count | explore (nutrition-almost) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-N04 | A badge earned by logging a meal is shown once the member is back on a tab | explore (nutrition-bronze-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-N05 | A month on the calorie target (±10%) earns the badge, whatever the protein | explore (nutrition-bronze-ready + DB-lowered protein) | fail (BUG-0015, 2026-12-09) |
| OB-N06 | 5-week month: 4 good weeks count, 3 don't (75%; spec says "3 of 4") | explore (nutrition-almost + DB-added weeks) | pass (spec question) |
| OB-N07 | Earned nutrition badges are kept after a missed month | explore | not tested yet |

## Badges screen

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-B01 | Earned and locked badges, tiers shown | explore | pass (f0eaf9e, 2026-12-23 RC) |
| OB-B02 | Badge detail sheet opens | explore | pass (f0eaf9e, 2026-12-23 RC) |
| OB-B03 | Equip one badge per category | explore | pass (f0eaf9e, 2026-12-23 RC) |
| OB-B04 | New-badge popup: Equip and Later | flow 01, explore | pass (f0eaf9e, 2026-12-23 RC: Later in flow 01, Equip explored) |
| OB-B05 | Badge detail sheet and grid are read cleanly by VoiceOver (no stray glyphs) | explore | pass in the accessibility tree (2026-12-09; BUG-0016 fixed); not checked by ear |
| OB-B06 | Badge detail sheet, grid and popup: medal artwork clear of the text | explore | pass (2026-12-09; BUG-0017 fixed) |
| OB-B07 | Equip from the new-badge popup fills the category slot; the equipped badge's sheet offers Unequip | explore (overload-silver-ready) | pass (f0eaf9e, 2026-12-23 RC) |

## UX round 1 (2026-12-11)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-U01 | Compact deload row: "Deload week · Plan a lighter week" opens to the two mark buttons (labelled "Hide deload options", expanded) | explore | pass (4185c1b, 2026-12-11 UX round) |
| OB-U02 | Mark this week from the row: "This week is a deload week" with Undo; Undo returns the row | explore | pass (f0eaf9e, 2026-12-23 RC) |
| OB-U03 | Mark last week from the row: confirmation, then "Last week was a deload week. Next deload available from …" (date 4 weeks on) | explore (overload-silver-ready) | pass (f0eaf9e, 2026-12-23 RC: Jan 11) |
| OB-U04 | Deload limit on the row: "Next deload available from …" | explore (deload-recent) | pass (f0eaf9e, 2026-12-23 RC: Jan 4) |
| OB-U05 | Train's Overload streak stat matches the badge streak | flow 01 + explore (overload-silver-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-U06 | Calendar Workouts tab: trained days with an accent edge, beat-last-time mark, deload band; legend matches; dark and light | explore | pass (f0eaf9e, 2026-12-23 RC, dark; BUG-0113 fixed, light not re-checked) |

## Release candidate (2026-12-23)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| OB-U07 | Home's This week line shows "overload streak N weeks" (also before anything is logged), matching Train, and updates after a save or a deload mark without a relaunch | explore (deload-pause, deload-unlocks-bronze, gold-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-U08 | AX5: Home's This week line with the streak wraps cleanly | explore (overload-silver-ready) | pass (f0eaf9e, 2026-12-23 RC) |
| OB-U09 | AX5: Train stat tiles, deload row and All time read in full | explore (overload-silver-ready) | fail (BUG-0193, f0eaf9e, 2026-12-23 RC) |
| OB-U10 | AX5: Badges equipped row and grid names read in full | explore (overload-silver-ready) | fail (BUG-0194, f0eaf9e, 2026-12-23 RC) |

