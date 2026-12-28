# Nutrition and progress calendar — test catalogue

Meal logging (photo, text and Quick add), editing, backdating, daily targets, and the progress calendar's
Nutrition and Workouts tabs. Feature spec: `docs/00-product/member-app-feature-notes.md` §2 and §3.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/nutrition-calendar/`,
**explore** means exploratory testing by `qa-nutrition-calendar`, and **phone** means a manual check on a real
device.

Rows marked "2026-12-24" are from `fix/mobile-rc-round@ae5524aa` (2026-12-24, final AX5 sweep pass on simulator B in `runs/2026-12-24-mobile-ax5-sweep-b.md`, not merged). Rows marked "88c03d0e" are from `fix/mobile-rc-round@88c03d0e` (2026-12-24, re-check of the last mobile fixes on simulator B in `runs/2026-12-24-mobile-recheck-b.md`, not merged). Rows marked "bef74f44" are from `fix/mobile-rc-round@bef74f44` (2026-12-24, second re-check of the last mobile fixes on simulator B in `runs/2026-12-24-mobile-recheck-b2.md`, not merged).

Rows marked "2026-12-23" are from `fix/mobile-rc-round@f79abed6` (NC-T02 and NC-T03: `@5f35b385`, Run 2) (2026-12-23, mobile fixes re-test in `runs/2026-12-23-mobile-fixes-nutrition-me.md`, not merged). Otherwise, latest results are from `ux/round-1@4185c1b` (2026-12-11, UX round, Run 1 in `runs/2026-12-11-nutrition-calendar.md`, not merged) where marked "2026-12-11 UX round"; before that, `fix/qa-round-3@d154133` (2026-12-11, regression pass in `runs/2026-12-11-regression.md`, not merged) where marked "2026-12-11 regression"; otherwise `fix/qa-round-2@31c422c` (app code `e9e1911`; re-test on 2026-12-10, Run 2 in
`runs/2026-12-10-nutrition-calendar-retest.md`), `fix/qa-round-2@29a44c3` (Run 1 of the same file) or `develop@77e9f94` (re-test on 2026-12-09, Run 1 in
`runs/2026-12-09-nutrition-calendar-retest.md`) where noted; other rows are from `test/qa-nutrition-calendar@b54e600`
(Run 2 in `runs/2026-12-08-nutrition-calendar.md`).

## Logging meals

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| NC-L01 | Quick add (name, calories, protein) logs a meal; today's total updates | flow 01 | pass (bef74f44, 2026-12-24; scenario `clean` not run, today was empty) |
| NC-L02 | Quick add edge cases: calories only, 0, large numbers, decimals, empty name | explore | pass (BUG-0018, BUG-0019 fixed; re-tested on 77e9f94; calories only re-checked on e9e1911) |
| NC-L03 | Text estimate: normal, vague and non-food descriptions | explore | pass (normal, non-food); vague not tested (AI budget) |
| NC-L04 | Photo estimate from the library; the photo is kept on the meal | explore | pass (BUG-0026 fixed; end to end on 77e9f94; the local upload is intermittent) |
| NC-L05 | Eat it again re-logs a recent meal | explore | pass (d154133, 2026-12-11 regression: re-logged a meal; totals 600 → 1,200) |
| NC-L06 | Meal idea uses what's left today | explore | pass |
| NC-L07 | Photo upload after the login token expired (15 min idle on Snap it) | explore | pass (BUG-0025 fixed; 2 runs on 77e9f94) |
| NC-L08 | Meal idea at or over today's target | explore | pass (BUG-0023 fixed; re-tested on 77e9f94) |
| NC-L09 | Quick add offers every value the spec's manual entry names (calories, protein, carbs, fat) | explore | pass (BUG-0032 fixed on e9e1911, not merged: optional Carbs and Fat save to Edit meal and the Nutrition and Home totals; the meal row shows protein only, by design) |
| NC-L10 | Estimate card "kcal left" line and "Meal logged" toast after the day's meals changed elsewhere (another device) within a minute | explore | pass (BUG-0033 fixed on 29a44c3, not merged; Eat it again and Quick add, meal added and deleted via the API) |
| NC-L11 | Pull to refresh on Nutrition picks up a meal added or deleted elsewhere (totals and list), today and an earlier day; Home agrees | explore | pass (29a44c3) |
| NC-L12 | Estimate card "kcal left" line when the day changes elsewhere while the add sheet is already open | explore | finding (29a44c3): the card keeps the figure from when the sheet opened; the toast is right (noted on BUG-0033) |
| NC-L13 | Meal and PR photos are stored at up to 1600 px on the long side (logos 400) | explore | pass (BUG-0028 fixed on 29a44c3: 2400 px upload stored at 1600x1067; logo by code only) |
| NC-L14 | Quick add Carbs and Fat: decimals and a comma ("12,5"), two decimals rounded to one, a lone ".", over 9,999.9 g shows the limit and disables Log it, 9,999.9 saves; inputs labelled | explore | pass (e9e1911) |
| NC-L15 | Quick add copy matches what's required (a name and calories) | explore | fail (BUG-0044, e9e1911) |
| NC-L16 | Today card macro bars are clearly visible on the dark card (Nutrition and Home) | explore | fail (BUG-0045, e9e1911: Carbs uses the gym's near-black secondary colour) |
| NC-L17 | Meal rows and Eat it again chips show thousands separators (10,000 and 2,310 kcal, after an edit) | explore | pass (BUG-0186 fixed; f79abed6, 2026-12-23) |

## Editing and backdating

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| NC-E01 | Edit a meal's calories and protein; totals update on Nutrition and Home | explore | pass on Nutrition (d154133, 2026-12-11 regression: calories 600 → 300 with the keyboard open, totals 1,200 → 900; Home not re-checked) |
| NC-E02 | Delete a meal; totals update | flow 01, explore | pass (4185c1b, 2026-12-11 UX round) |
| NC-E03 | Add and edit meals on earlier days (Previous day) | explore | pass (adding re-checked on 29a44c3) |
| NC-E04 | 30-day limit: day 30 allowed, day 31 not | explore | pass (77e9f94) |
| NC-E05 | Next day stops at today | explore | pass |
| NC-E06 | Delete asks for confirmation; Cancel keeps the meal | flow 01, explore | pass |
| NC-E07 | Edit: clearing a number and saving | explore | pass (BUG-0020 fixed; re-tested on 77e9f94) |
| NC-E08 | An earlier day before the member's plan was saved | explore | pass (BUG-0022 fixed; re-tested on 77e9f94) |

## Targets

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| NC-T01 | kcal left: no meals, on target, over target | explore | pass (77e9f94) |
| NC-T02 | Members can change their daily targets (spec §2) | explore | pass (BUG-0185 fixed; 5f35b385, 2026-12-23: by choosing a pace in Nutrition's Change targets; own numbers still not offered, a product decision) |
| NC-T03 | Change targets sheet: "Calculating your targets…", current pace selected, pace change updates the line, toast "Targets updated · N kcal a day", today's card updates; no link on earlier days; recalculated after a profile weight edit | explore | pass (5f35b385, 2026-12-23, twice; the loading text was too brief to see) |

## Progress calendar

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| NC-C01 | Nutrition tab: on-target days (calories ±10%, protein ≥90%) marked; others not | explore | pass (d154133, 2026-12-11 regression: today off target with 900 of 2,310 kcal; earlier results stand for on-target days) |
| NC-C02 | Month navigation; today and future days | explore | pass |
| NC-C03 | Workouts tab: workout days, deload weeks, day sheet | explore | pass (d154133, 2026-12-11 regression: Workouts tab opens, "No workouts this month" after scenario clean; day sheet not re-run) |
| NC-C04 | A meal near midnight counts on the gym's local day | explore | pass (device and gym both Asia/Manila) |
| NC-C05 | Calendar boundaries: calories exactly ±10%, protein exactly and just under 90% | explore | pass via the API and app labels (BUG-0024 fixed; re-tested on 77e9f94) |
| NC-C06 | Nutrition screen accessibility labels (Log a meal, meal rows) | explore | pass in the accessibility tree (BUG-0021 fixed; re-tested on 77e9f94) |

## UX round 1 (2026-12-11)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| NC-U01 | Nutrition is the one place to log meals: Log a meal sheet (Snap it, Describe it, Quick add, Eat it again); AI coach links to it ("Log meals in Nutrition") | explore | pass (4185c1b, 2026-12-11 UX round) |
| NC-U02 | Calendar Nutrition tab legend (On target, Almost, Off target, Logged without a target) matches the cells; an on-target day is marked; dark and light | explore | pass (4185c1b, 2026-12-11 UX round: 2,300 of 2,310 kcal and 150 g protein → on target) |
| NC-U03 | Calendar opened with a date from Home's week card outlines that day | explore | pass (4185c1b, 2026-12-11 UX round) |
| NC-U04 | Nutrition, Log a meal and Quick add at XXL text (after a relaunch) | explore | pass (4185c1b, 2026-12-11 UX round; "Describe it" wraps to two lines) |
| NC-U05 | Nutrition, Log a meal and Quick add at AX5 (after a relaunch): words whole, Log it reachable | explore | pass (ae5524aa, 2026-12-24) |
| NC-U06 | Change targets sheet at AX5: pace names whole, Goal date / Per week / Daily readable, Save targets reachable | explore | pass (BUG-0211 fixed, bef74f44, 2026-12-24, twice: "Balanced" whole with Recommended on its own line under it; stats stacked and readable; Close saves nothing) |
| NC-U07 | Progress calendar at AX5: Nutrition and Workouts tabs, grid and legend | explore | pass (ae5524aa, 2026-12-24; day sheet not tested) |
| NC-U08 | Weigh-in sheet at AX5: text, field, Save and Cancel on screen | explore | pass (ae5524aa, 2026-12-24) |
| NC-U09 | Nutrition at the default size after the AX5 sweep looks as before | explore | pass (bef74f44, 2026-12-24, after the auto-fit removal) |
| NC-U10 | Change targets sheet at the default size: three stats across on each card, Recommended beside Balanced; Close saves nothing | explore | pass (bef74f44, 2026-12-24) |

