# Nutrition and calendar test runs — 2026-12-23

## Run 1: release-candidate regression

- **Build:** `qa/rc-2026-12-23@f0eaf9e` (develop at f0eaf9e; API on 9001 and Metro on 9005 from this worktree)
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4. The workouts QA agent used the other simulator, signed
  in as the fixture member, at the same time.
- **Who:** `qa-nutrition-calendar` agent, 2026-12-23 between 01:14 and 01:56 Manila time (device and gym both
  Asia/Manila)

A regression run for the beta bar: the scripted flow, then exploration of the main flows and what changed since
2026-12-11 (meal-log idempotency, AI and upload abuse limits, Home's This week card, the calendar opened on a day,
large-text layouts on Nutrition and Log a meal).

Data: scenario `clean` was **not** run, because it wipes the fixture member's workout sessions and deload weeks,
which the workouts agent was using. The fixture member had no meals in the last 31 days, so flow 01 ran as is. All
meals were added as "QA …" (in the app, or through the API for the calendar boundary days and the photo-delete
checks) and all 13 were deleted at the end; the photo-estimated meal was deleted in the app. The day and the
November and December calendars were empty again afterwards. Workout data was only viewed. One sample meal photo
(from the other simulator's library) was added to this simulator's photo library.

AI requests: 3 (two text estimates, one photo estimate). The Log a meal counters agree (text 58 → 56, photo 19 → 18).

### Scripted flows

No flow changes were needed.

| Flow | Scenario | Result |
|------|----------|--------|
| 01-quick-add | none (today already empty; `clean` skipped, see above) | pass |

### Checks

| Check | Result |
|-------|--------|
| Quick add: 0 kcal with a name | pass (logs; 0 kcal row) |
| Quick add: 999999 kcal | pass ("Up to 10,000 kcal per meal.", Log it disabled) |
| Quick add: exactly 10,000 kcal and 12.5 g protein | pass (saved 10000 / 12.5; shown as P 13 g) |
| Quick add: calories but no name; protein only | pass (Log it disabled; the caption says a name and calories are needed) |
| Quick add: double tap on Log it | pass (one meal saved) |
| API: blank (spaces only) name, a date 31 days back, a future date | pass (400 VALIDATION_FAILED; 422 FOOD_LOG_DATE_OUT_OF_RANGE twice) |
| Over target, exactly on target, no meals (Nutrition and Home) | pass ("7,690 kcal over", "0 kcal left", "2,310 kcal left"; Meal idea shows "Target reached") |
| Edit calories and protein (10000 → 2310, 12.5 → 151); Nutrition and Home totals | pass |
| Delete a meal; Nutrition and Home totals | pass (flow 01 and the photo meal) |
| Delete a photo-logged meal | pass, with one intermittent timeout (see Notes) |
| Backdating: 30 Previous day taps reach Nov 23; add a meal there | pass ("No plan on this day, so there are no targets."; meal saved on Nov 23) |
| Day 31 (Nov 22) | pass (shown read-only: "Meals older than 30 days can't be added or changed.") |
| Next day stops at today | pass (Next day disabled on Today) |
| Eat it again at ½× portion | pass (150 kcal / 10 g saved as "QA double (½× portion)"; "puts you 600 kcal over" was right) |
| Text estimate, normal meal | pass (315 kcal / 15 g protein; over-target line right) |
| Text estimate, vague ("QA food") | pass (250 kcal with a note that the values are approximate; not logged) |
| Text estimate, non-food | not tested (AI budget) |
| Photo estimate from the library; photo kept on the meal | pass (520 kcal, "Grilled chicken breast with white rice and steamed broccoli"; photoUrl saved; the app still doesn't show the photo, as noted on BUG-0026) |
| Meal idea | not tested (AI budget; the over-target state "Target reached" was checked) |
| Members can change their targets (spec §2) | fail (BUG-0185) |
| Calendar Nutrition tab: on target, almost, off target, logged without a target | pass (cells and labels match the API for Dec 16–23 and Nov 23) |
| Calendar boundaries: calories exactly +10% and −10%, one kcal past; protein exactly 90% and just under | pass (2541 and 2079 kcal with 135.9 g on target; 2542 kcal, 2078 kcal and 135.8 g almost) |
| Calendar month navigation; today; future days | pass (Next month disabled in December; future days dimmed; "December 23, today, on target") |
| Calendar Workouts tab and day sheet | pass (the other agent's two sessions today, with "Beat last time"; day sheet lists both) |
| Calendar deload weeks | not tested (seeding one needs a scenario, which wipes the workouts agent's data) |
| Home This week card: day labels, summary, tapping a day opens the calendar on it | pass (Tuesday → Nutrition tab with Dec 22 outlined) |
| Home This week after meals were added elsewhere (API) | pass after pull to refresh (before it, Monday and Tuesday read "no meals logged") |
| Meal near midnight counts on the gym's local day | pass (meals at 01:17 Manila, Dec 22 in UTC, counted on Dec 23) |
| Meal rows and Eat it again chips number format | fail (BUG-0186) |
| Nutrition, Log a meal and Quick add at AX5 text | pass (Log a meal and Meal idea stack; options stack; Quick add scrolls to Log it) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0185 | medium | Members can't change their daily calorie and protein targets after onboarding |
| BUG-0186 | low | Nutrition: meal rows and Eat it again chips show calories without a thousands separator ('10000 kcal', '2310 kcal') |

No duplicates were updated.

### Notes

- **Photo meal delete timed out once.** Deleting the photo-estimated meal in the app showed "The request timed out.
  Check your connection and try again." and kept the Edit meal sheet open, though the server had deleted the meal
  (the totals behind the sheet had already dropped). Not filed: two later photo-meal deletes (one in the app, one
  through the API at 0.5 s) were quick. The API waits for the Cloudinary photo delete before it answers
  (`edit-food-log.use-case.ts`, `remove()`), so a slow Cloudinary call would hit the app's 20 s timeout; answering
  first, as BUG-0131 did for account delete, would avoid it.
- **Flow flakes in my ad-hoc flows, not app bugs:** "Close" matches the sheet's full-screen backdrop first and
  Maestro taps its centre, which is under the sheet, so the sheet stays open (tap the X by position or the area
  above the sheet). The "Describe it" field's label is "What did you eat? e.g. …", so it needs a `.*` regex. A
  31-tap Next day loop ran past a 400 s limit. A swipe that doesn't start at the top of Home leaves it overscrolled
  with a blank band above the greeting until the next scroll.
- A dev-only LogBox toast ("Open debugger to view warnings") appeared once on Nutrition.
- Can't test on the simulator: the camera (the photo library was used), haptics, notifications, HealthKit,
  real-device performance.
