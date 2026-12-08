# Nutrition and progress calendar test runs — 2026-12-08

## Run 1: setup

- **Build:** `test/qa-nutrition-calendar` (on `test/qa-overload-badges`, PR #77)
- **Device:** iPhone 17 Pro simulator, iOS 26.4
- **Who:** integrating session, while writing flow 01 and the agent

| Check | Result |
|-------|--------|
| Quick add "QA quick add" 500 kcal / 30 g: logged; Nutrition reads "Today: 500 of 2310 calories eaten" | pass |
| "Delete meal" in the edit sheet deletes the meal | not confirmed (one tap left the sheet open; left for the QA run) |

Notes for the QA run:
- In the Nutrition screen's accessibility tree, the "Log a meal" button and the meal rows include icon glyphs
  (the BUG-0004 and BUG-0016 pattern).
- The simulator's SpringBoard crashed once during setup; this is an environment issue, already noted on 2026-12-08.

## Run 2: full pass

- **Build:** `test/qa-nutrition-calendar@b54e600` with uncommitted QA setup (on `test/qa-overload-badges`, PR #77,
  on `fix/workouts-qa-round-1`, PR #76)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (device time zone Asia/Manila, same as the dev gym)
- **Who:** `qa-nutrition-calendar` agent, run on 2026-12-09 between 00:20 and 02:00 Manila time

Scenario `clean` unless noted. Ad-hoc flows are in `.qa-output/nc/`. AI calls used: 2 text estimates and
1 meal idea; the one photo estimate was blocked (see notes).

| Check | Result |
|-------|--------|
| Flow 01: Quick add "QA quick add" 500 kcal / 30 g, then delete it | pass |
| "Delete meal" asks "Delete this meal?" (Cancel / Delete); Delete removes the meal (the Run 1 lead was this confirm alert) | pass |
| Quick add: calories only; 0 kcal / 0 g | pass |
| Quick add: protein only, or a blank name (spaces), keeps Log it disabled | pass |
| Quick add: protein with 2 decimals (12.55) is saved rounded to 12.6 | pass |
| Quick add: protein 10000 or more | fail (BUG-0018) |
| Quick add: calories over 10000 show the raw API message | fail (BUG-0018) |
| Quick add: protein "1.2.3" or "3..5" is dropped without a message | fail (BUG-0019) |
| Text estimate, normal meal ("1 cup rice and 2 pcs chicken adobo"): 520 kcal, P 29 / C 62 / F 13, note shown; logged at 1½× (780 kcal) | pass |
| Text estimate, non-food ("a red brick and a phone charger"): 0 kcal and a "not food" note; Log it is still offered | pass (see notes) |
| Text estimate, vague ("food") | not tested (AI budget) |
| Photo estimate from the library | blocked (local photo upload returns 500, environment) |
| Photo upload after the access token expired (15 min idle on Snap it) | fail (BUG-0025) |
| The photo is kept on the meal | fail (BUG-0026, confirmed through the API and code) |
| Edit calories and protein; Nutrition and Home's today card update (612 of 2310, 1,698 left) | pass |
| Edit: clearing protein or calories and saving keeps the old value | fail (BUG-0020) |
| Delete: totals update on Nutrition and Home | pass |
| Previous day: add "QA yesterday" and edit it (700 to 650 kcal); saved on Dec 8 at noon | pass |
| Day 30 (Mon, Nov 9): add a meal; saved on Nov 9 | pass |
| Day 31 (Sun, Nov 8): read-only with "Meals older than 30 days can't be added or changed."; API refuses day 31 and tomorrow (FOOD_LOG_DATE_OUT_OF_RANGE) | pass |
| Days before the plan was saved show "Set up your plan" | fail (BUG-0022) |
| Next day stops at today | pass |
| kcal left: no meals (2,310 left), exactly on target (0 left), over (250 kcal over, orange; toast "250 kcal over today") | pass |
| Members can change their targets (spec §2) | finding: only by choosing a pace in plan setup, no way to type their own numbers (known gap, not filed) |
| Eat it again: re-log "QA zero" 400 kcal / 25 g | pass |
| Meal idea uses what's left (518 kcal, 46 g protein); "I ate this" logs it | pass (see notes) |
| Meal idea at or over target | fail (BUG-0023) |
| Calendar Nutrition tab: on target, almost, off, "meals logged without calories", "no plan that day" | pass |
| Calendar boundaries: calories +10% (2541) and -10% (2079) on target, 2542 almost | pass |
| Calendar boundary: protein just under 90% (135.8 g, 135.5 g of 151 g) | fail (BUG-0024) |
| Calendar: Next month stops at the current month; future days can't be opened; Previous month works | pass |
| Calendar: tapping a day opens Nutrition on that day; the calendar icon goes back | pass |
| Calendar Workouts tab: workout days, "beat last time", deload week Nov 23 to 29, day sheet (Strength, 10:00 AM, 45 min) | pass (scenario `overload-deload-pause`) |
| Time zone: meals logged at 00:36 Manila (16:36 UTC the day before) count on Dec 9; DB rows at 23:59 and 00:01 Manila land on Dec 6 and Dec 7 | pass |
| Time zone with the device in a different zone from the gym | not tested (simulator uses the host zone, which is the gym's) |
| Nutrition screen accessibility labels | fail (BUG-0021) |
| Camera, haptics, notifications, HealthKit, real-device performance | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0018 | medium | Quick add: protein of 10000 g or more fails with "Internal server error"; calories over 10000 show a raw API message |
| BUG-0019 | medium | Quick add: a protein value with two dots ("1.2.3") is silently dropped and the meal saves without protein |
| BUG-0020 | medium | Edit meal: clearing protein (or calories) and tapping Save changes closes the sheet but keeps the old value |
| BUG-0021 | low | Nutrition screen: VoiceOver reads icon glyphs in the "Log a meal" button and at the end of each meal row |
| BUG-0022 | low | Nutrition, earlier days: days before the plan was made show "Set up your plan" to a member who already has one |
| BUG-0023 | low | Meal idea is still offered when the member is at or over target, and promises a meal that fits 0 kcal |
| BUG-0024 | medium | Progress calendar: a day just under 90% protein is marked on target, because protein is rounded to whole grams before the check |
| BUG-0025 | medium | Snap it: choosing a photo after the login token has expired fails with "Invalid or expired token" |
| BUG-0026 | medium | A photo-logged meal doesn't keep its photo: the photo URL is never saved on the meal |

### Notes

- **Photo estimate (environment):** `POST …/ai/food-photo` returned 500 locally, both from the app (which timed out
  after a token refresh) and from curl with a fresh token. Cloudinary answered slowly (about 9 s) from this network,
  and the API's log wasn't available to the agent, so the cause isn't confirmed. Re-test the photo path off the
  office network.
- **Non-food text:** the estimate is 0 kcal with the note "These are not food and should not be consumed."; logging
  it is still allowed. Left as is.
- **Meal idea:** the dish was logged under its slot name, "Lunch" (at 1:19 AM), not the dish, and the item list isn't
  kept. Seen once and not reproduced, to stay within the AI budget.
- **Flow fixes (test-only):** on the Nutrition screen, the "Log a meal" and "Add a meal to …" buttons need regexes
  with a leading `.*` (BUG-0021's glyph prefix). Tapping "Close" or "Back" right after a sheet opens can be swallowed;
  wait for the animation first. A scenario that awards a badge needs `subflows/dismiss-badge-popup.yaml` after
  launch.
- The fixture member was left on scenario `clean`, with no meals; every "QA " meal and the "Lunch" idea meal were
  deleted.

## Run 3: re-test after the fixes for BUG-0018 to BUG-0026 (2026-12-09)

- **Build:** `test/qa-nutrition-calendar` (uncommitted at test time)
- **Device:** iPhone 17 Pro simulator, iOS 26.4; API checks with curl against the local API
- **Who:** integrating session

| Check | Bug | Result |
|-------|-----|--------|
| API: protein 99999 g refused with "proteinG must not be greater than 9999.9" (400) | BUG-0018 | pass |
| Quick add: 20000 kcal shows "Up to 10,000 kcal per meal." | BUG-0018 | pass |
| Quick add: typing "1.2.3" in protein gives "1.23" | BUG-0019 | pass |
| Edit meal: clearing protein shows "Enter a number (0 is fine)." and disables Save changes | BUG-0020 | pass |
| Nutrition labels: "Log a meal. Snap, describe or re-log"; rows "QA limits, 2:17 AM, protein 1 grams, 800 calories" (no glyphs) | BUG-0021 | pass; "1 grams" fixed to "1 gram" during the run |
| Mon, Nov 23 (before the plan): "No plan on this day, so there are no targets." instead of Set up your plan | BUG-0022 | pass |
| Over today's target: "Meal idea. You've reached today's target", disabled | BUG-0023 | pass |
| Calendar API: 135.8 g against 151 g is ALMOST (protein missed); 135.9 g is ON_TARGET; both shown as 136 g | BUG-0024 | pass (the shared 136 g display can look odd side by side) |
| Photo upload after the token expires refreshes and retries | BUG-0025 | not tested (needs a 15-minute idle; code review) |
| API: an own-folder photo URL is stored on the meal (201, photo_url set); another member's URL → 422 FOOD_LOG_PHOTO_NOT_ALLOWED; an http URL → 400 | BUG-0026 | pass |
| Photo estimate end to end in the app | BUG-0026 | blocked (the local photo upload returns 500, environment) |
| Nutrition flow 01 (row label updated for BUG-0021) | — | pass |
| Workouts flows 01–04 (regression after `api.upload` moved onto `request()`) | — | pass (4/4) |

Notes:
- Two "Close" elements are on screen while a sheet is open: a full-screen backdrop and the sheet's X. Flows must
  tap `index: 1`. This is a test note, not a bug.
- The QA agent's run printed the repo `.env` Cloudinary settings, including the API secret, into its own session.
  The secret was not found in any repo, test-output or log file. It should be rotated, and the QA agents now refuse
  to read `.env` files.

## Run 4: re-test after the code-review fixes (2026-12-09)

- **Build:** `test/qa-nutrition-calendar` (uncommitted at test time)
- **Who:** integrating session: API checks with curl, then the full Maestro suite

| Check | Result |
|-------|--------|
| Photo URL with userinfo, query and fragment from the member's own folder: accepted, stored as the clean rebuilt URL | pass |
| Malformed escape (`%E0%A4`) and backslash traversal (`%5C..%5C`): 422 `FOOD_LOG_PHOTO_NOT_ALLOWED`, no 500 | pass |
| Calendar day protein to one decimal: 135.9 g ON_TARGET, 135.8 g ALMOST (no longer both "136") | pass |
| Daily totals: today's protein comes back as a whole number, so the Nutrition bar has no long decimals | pass |
| Exactly 90% protein for whole targets 1–500, and exactly ±10% calories | pass (unit tests) |
| Meal delete removes its photo (best effort); account deletion deletes by `members/<id>/` | pass (unit tests); Cloudinary not reachable locally |
| analyse-meal refuses a photo that isn't the member's own | pass (unit tests) |
| Uploads use an explicit public id, so dynamic-folder Cloudinary accounts work | not tested: needs one real upload where Cloudinary is reachable |
| API tests 133 suites / 802 tests; API and mobile typecheck; web lint | pass |
| Maestro: nutrition 01, workouts 01–04, overload 01 (scenario overload-silver-ready) | pass (6/6) |
