# Nutrition and progress calendar — test catalogue

Meal logging (photo, text and Quick add), editing, backdating, daily targets, and the progress calendar's
Nutrition and Workouts tabs. Feature spec: `docs/00-product/member-app-feature-notes.md` §2 and §3.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/nutrition-calendar/`,
**explore** means exploratory testing by `qa-nutrition-calendar`, and **phone** means a manual check on a real
device.

Latest results are from `qa/rc-2026-12-23@f0eaf9e` (2026-12-23, release-candidate regression, Run 1 in `runs/2026-12-23-nutrition-calendar.md`) where marked "2026-12-23 RC"; before that, `ux/round-1@4185c1b` (2026-12-11, UX round, Run 1 in `runs/2026-12-11-nutrition-calendar.md`, not merged) where marked "2026-12-11 UX round"; before that, `fix/qa-round-3@d154133` (2026-12-11, regression pass in `runs/2026-12-11-regression.md`, not merged) where marked "2026-12-11 regression"; otherwise `fix/qa-round-2@31c422c` (app code `e9e1911`; re-test on 2026-12-10, Run 2 in
`runs/2026-12-10-nutrition-calendar-retest.md`), `fix/qa-round-2@29a44c3` (Run 1 of the same file) or `develop@77e9f94` (re-test on 2026-12-09, Run 1 in
`runs/2026-12-09-nutrition-calendar-retest.md`) where noted; other rows are from `test/qa-nutrition-calendar@b54e600`
(Run 2 in `runs/2026-12-08-nutrition-calendar.md`).

## Logging meals

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| NC-L01 | Quick add (name, calories, protein) logs a meal; today's total updates | flow 01 | pass (f0eaf9e, 2026-12-23 RC) |
| NC-L02 | Quick add edge cases: calories only, 0, large numbers, decimals, empty name | explore | pass (f0eaf9e, 2026-12-23 RC: 0 kcal, 999999 refused with the limit, 10,000 kcal with 12.5 g, no name, protein only) |
| NC-L03 | Text estimate: normal, vague and non-food descriptions | explore | pass (f0eaf9e, 2026-12-23 RC: normal and vague "food", which gets a generic estimate with an "approximate" note; non-food not tested, AI budget) |
| NC-L04 | Photo estimate from the library; the photo is kept on the meal | explore | pass (f0eaf9e, 2026-12-23 RC: photoUrl saved on the meal; the app still shows no photo, as noted on BUG-0026) |
| NC-L05 | Eat it again re-logs a recent meal | explore | pass (f0eaf9e, 2026-12-23 RC: re-logged at ½× portion, 150 kcal / 10 g) |
| NC-L06 | Meal idea uses what's left today | explore | not tested (f0eaf9e, 2026-12-23 RC, AI budget); last pass on b54e600 |
| NC-L07 | Photo upload after the login token expired (15 min idle on Snap it) | explore | pass (BUG-0025 fixed; 2 runs on 77e9f94) |
| NC-L08 | Meal idea at or over today's target | explore | pass (f0eaf9e, 2026-12-23 RC: "Target reached" over and exactly on target) |
| NC-L09 | Quick add offers every value the spec's manual entry names (calories, protein, carbs, fat) | explore | pass (BUG-0032 fixed on e9e1911, not merged: optional Carbs and Fat save to Edit meal and the Nutrition and Home totals; the meal row shows protein only, by design) |
| NC-L10 | Estimate card "kcal left" line and "Meal logged" toast after the day's meals changed elsewhere (another device) within a minute | explore | pass (BUG-0033 fixed on 29a44c3, not merged; Eat it again and Quick add, meal added and deleted via the API) |
| NC-L11 | Pull to refresh on Nutrition picks up a meal added or deleted elsewhere (totals and list), today and an earlier day; Home agrees | explore | pass (29a44c3) |
| NC-L12 | Estimate card "kcal left" line when the day changes elsewhere while the add sheet is already open | explore | finding (29a44c3): the card keeps the figure from when the sheet opened; the toast is right (noted on BUG-0033) |
| NC-L13 | Meal and PR photos are stored at up to 1600 px on the long side (logos 400) | explore | pass (BUG-0028 fixed on 29a44c3: 2400 px upload stored at 1600x1067; logo by code only) |
| NC-L14 | Quick add Carbs and Fat: decimals and a comma ("12,5"), two decimals rounded to one, a lone ".", over 9,999.9 g shows the limit and disables Log it, 9,999.9 saves; inputs labelled | explore | pass (e9e1911) |
| NC-L15 | Quick add copy matches what's required (a name and calories) | explore | pass (f0eaf9e, 2026-12-23 RC: "A name and calories are all you need"; Log it disabled without a name) |
| NC-L16 | Today card macro bars are clearly visible on the dark card (Nutrition and Home) | explore | fail (BUG-0045, e9e1911: Carbs uses the gym's near-black secondary colour) |
| NC-L17 | A fast double tap on Log it saves one meal | explore | pass (f0eaf9e, 2026-12-23 RC) |
| NC-L18 | Meal rows and Eat it again chips format calories like the rest of the screen (2,310 kcal) | explore | fail (BUG-0186, f0eaf9e, 2026-12-23 RC) |

## Editing and backdating

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| NC-E01 | Edit a meal's calories and protein; totals update on Nutrition and Home | explore | pass (f0eaf9e, 2026-12-23 RC: 10000 → 2310 kcal, 12.5 → 151 g; Nutrition and Home) |
| NC-E02 | Delete a meal; totals update | flow 01, explore | pass (f0eaf9e, 2026-12-23 RC) |
| NC-E03 | Add and edit meals on earlier days (Previous day) | explore | pass (f0eaf9e, 2026-12-23 RC: meal added on Nov 23, day 30) |
| NC-E04 | 30-day limit: day 30 allowed, day 31 not | explore | pass (f0eaf9e, 2026-12-23 RC: Nov 22 read-only with the 30-day notice; API 422 FOOD_LOG_DATE_OUT_OF_RANGE) |
| NC-E05 | Next day stops at today | explore | pass (f0eaf9e, 2026-12-23 RC: Next day disabled on Today) |
| NC-E06 | Delete asks for confirmation; Cancel keeps the meal | flow 01, explore | pass (f0eaf9e, 2026-12-23 RC, flow 01) |
| NC-E07 | Edit: clearing a number and saving | explore | pass (BUG-0020 fixed; re-tested on 77e9f94) |
| NC-E08 | An earlier day before the member's plan was saved | explore | pass (BUG-0022 fixed; re-tested on 77e9f94) |
| NC-E09 | Delete a photo-logged meal: the sheet closes and the totals update | explore | pass (f0eaf9e, 2026-12-23 RC; 1 timeout in 3 deletes, server had deleted it; see the run notes) |

## Targets

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| NC-T01 | kcal left: no meals, on target, over target | explore | pass (f0eaf9e, 2026-12-23 RC) |
| NC-T02 | Members can change their daily targets (spec §2) | explore | fail (BUG-0185, f0eaf9e, 2026-12-23 RC) |

## Progress calendar

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| NC-C01 | Nutrition tab: on-target days (calories ±10%, protein ≥90%) marked; others not | explore | pass (f0eaf9e, 2026-12-23 RC: on target, almost, off target and logged without a target, Dec 16–23 and Nov 23) |
| NC-C02 | Month navigation; today and future days | explore | pass (f0eaf9e, 2026-12-23 RC) |
| NC-C03 | Workouts tab: workout days, deload weeks, day sheet | explore | pass (f0eaf9e, 2026-12-23 RC: workout days and day sheet; deload weeks not tested, seeding wipes the workouts agent's data) |
| NC-C04 | A meal near midnight counts on the gym's local day | explore | pass (f0eaf9e, 2026-12-23 RC: meals at 01:17 Manila, Dec 22 UTC, count on Dec 23) |
| NC-C05 | Calendar boundaries: calories exactly ±10%, protein exactly and just under 90% | explore | pass (f0eaf9e, 2026-12-23 RC: API and app labels at exactly ±10% and 90%, and one unit past) |
| NC-C06 | Nutrition screen accessibility labels (Log a meal, meal rows) | explore | pass in the accessibility tree (BUG-0021 fixed; re-tested on 77e9f94) |

## UX round 1 (2026-12-11)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| NC-U01 | Nutrition is the one place to log meals: Log a meal sheet (Snap it, Describe it, Quick add, Eat it again); AI coach links to it ("Log meals in Nutrition") | explore | pass (4185c1b, 2026-12-11 UX round) |
| NC-U02 | Calendar Nutrition tab legend (On target, Almost, Off target, Logged without a target) matches the cells; an on-target day is marked; dark and light | explore | pass (4185c1b, 2026-12-11 UX round: 2,300 of 2,310 kcal and 150 g protein → on target) |
| NC-U03 | Calendar opened with a date from Home's week card outlines that day | explore | pass (f0eaf9e, 2026-12-23 RC: Tuesday on This week opens Dec 22 outlined) |
| NC-U04 | Nutrition, Log a meal and Quick add at XXL text (after a relaunch) | explore | pass (f0eaf9e, 2026-12-23 RC, at AX5 after BUG-0118 and BUG-0122) |
| NC-U05 | Home This week card: day labels and summary match the calendar; a day opens the calendar on it; pull to refresh picks up meals added elsewhere | explore | pass (f0eaf9e, 2026-12-23 RC) |

