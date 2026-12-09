# Nutrition and progress calendar test runs — 2026-12-09 (re-test)

## Run 1: re-test of BUG-0018 to BUG-0026 after #83

- **Build:** `develop@77e9f94` (debug build, Metro on port 9005)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (device time zone Asia/Manila, same as the dev gym)
- **Who:** `qa-nutrition-calendar` agent, 22:15 to 23:30 Manila time

Scenario `clean`. Ad-hoc flows are in `.qa-output/nc-retest/`. Meals for the boundary and target checks were added
through the API (`POST food-logs`); everything else went through the app. AI calls used: 1 photo estimate.

### Scripted flows

| Flow | Result |
|------|--------|
| 01-quick-add | pass |

### Bug re-tests

Each was reproduced with the board's steps twice unless noted.

| Check | Bug | Result |
|-------|-----|--------|
| Quick add: 20000 kcal shows "Up to 10,000 kcal per meal."; protein 99999 shows "Up to 9,999.9 g per meal."; Log it disabled in both. API: protein 99999 or 10000 and calories 20000 are 400s, no 500 | BUG-0018 | pass (fixed) |
| Quick add: typing "1.2.3" in protein gives "1.23"; the meal saves with protein | BUG-0019 | pass (fixed) |
| Edit meal: clearing protein, then calories, shows "Enter a number (0 is fine)." and disables Save changes; a new value saves and today's total updates | BUG-0020 | pass (fixed) |
| Nutrition labels: "Log a meal. Snap, describe or re-log", "Add a meal to yesterday. Snap, describe or re-log", rows "QA edit, 10:31 PM, protein 20 grams, 150 calories"; no glyphs | BUG-0021 | pass (fixed; checked in the accessibility tree, VoiceOver not driven) |
| Mon, Nov 23 and Mon, Nov 9 (before the Nov 24 plan): "No plan on this day, so there are no targets." and "Add a meal to …"; no Set up your plan | BUG-0022 | pass (fixed) |
| Exactly on target (0 kcal left) and 250 kcal over: Meal idea shows "Target reached" (label "Meal idea. You've reached today's target"); tapping it opens nothing | BUG-0023 | pass (fixed) |
| Calendar: 2310 kcal with 135.8 g (Dec 4) and 135.5 g (Dec 2) are "almost on target"; 135.9 g (Dec 3) and 2541 kcal / 151 g (Dec 1) are "on target" (API and app labels) | BUG-0024 | pass (fixed) |
| Snap it: choose a photo after the access token expired (parked 16 min) | BUG-0025 | pass (fixed): no "Invalid or expired token" either time; run 1 got past auth and then timed out on the upload (environment), run 2 uploaded and estimated the photo |
| Photo estimate logged in the app: the meal's `photoUrl` is the member's own folder (`members/<memberId>/food-logs/…`). API: another member's folder or another host is 422 `FOOD_LOG_PHOTO_NOT_ALLOWED`; an http URL is 400 | BUG-0026 | pass (fixed; end to end 1 of 1, within the AI budget, plus the API checks) |

### Open bugs in this area

| Bug | Check | Result |
|-----|-------|--------|
| BUG-0028 | `cloudinary.adapter.ts` still applies the 400×400 limit to every upload | unchanged (code; upload not reachable locally) |
| BUG-0030 | Session saved at 8:18 PM Manila: calendar day sheet reads "Strength, 08:18 PM, 1 minute" | unchanged (1 of 1; `formatLocalTime` still pads the hour) |
| BUG-0011 | Meal logs have no idempotency key | not re-tested (needs a slow network) |

### Exploration around the fixes

| Area | Check | Result |
|------|-------|--------|
| Quick add | Protein with 2 decimals (12.55) is accepted and saved rounded (the API itself refuses 2 decimals with a raw validator message; the app never sends them) | pass |
| Quick add | Only Calories and Protein can be entered; the spec's manual entry includes "other values" | fail (BUG-0032) |
| Edit | Change calories and protein; Nutrition and Home's today card agree (0 kcal left, 151/151 g) | pass |
| Backdating | Day 30 (Mon, Nov 9) can be added to; day 31 (Sun, Nov 8) is read-only with "Meals older than 30 days can't be added or changed." | pass |
| Targets | kcal left: no meals (2,310 left), on target (0 left), over (250 kcal over, orange) | pass |
| Calendar | Nutrition tab colours and labels; today marked; future days have no status | pass |
| Calendar | Tapping a day opens Nutrition on that day | pass |
| Nutrition | A meal logged elsewhere (API) within a minute of opening the screen doesn't show until the cache expires (60 s); there is no pull to refresh | finding, not filed (see notes) |
| Photo | Photo estimate from the library: chicken, broccoli and rice, 520 kcal, P 43 / C 52 / F 11; logged with its photo | pass (the upload failed with 500 or a timeout 2 of 4 tries: environment) |
| Photo | The meal row shows the photo | finding: no thumbnail anywhere; the photo is stored but not shown (not filed; the spec doesn't say it must be shown) |
| Estimate, toast | "After this you'll have … left" and the "Meal logged" toast after the day's meals changed elsewhere within a minute | fail (BUG-0033) |
| Text estimate, meal idea | | not tested (not needed for this re-test; AI budget kept for the photo) |
| Camera, haptics, notifications, HealthKit, real-device performance | | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0032 | low | Quick add has no carbs or fat fields, so manual entry can't record the spec's "other values" |
| BUG-0033 | medium | Log a meal: "kcal left" on the estimate card and the "Meal logged" toast use cached totals up to a minute old, so they contradict the day card |

### Notes

- **Totals and list once disagreed (added to BUG-0033's notes):** once, after a meal was added through the API, Nutrition showed "2560 of 2310"
  and "250 kcal over" while the meal list still lacked that meal (the list summed to 2310). The day totals and the
  meal list are separate queries with a 60 s staleTime, and the list loads a moment later than the totals, so one
  can be refetched while the other is still "fresh". A scripted repeat didn't reproduce the mismatch (both were
  fetched fresh after sign-in), so it isn't filed on its own. It only affects meals logged from another device or the web.
- **Day screen protein:** a day the calendar marks "almost on target" at 135.8 g of 151 g still shows "136/151 g" and
  "P 136 g" on Nutrition, which reads as over 90%. Already noted in Run 3 of 2026-12-08; left as a note.
- **Flow fixes (test-only):** Home's "Log a meal" opens Nutrition with the add sheet already open, and the sheet hides
  the screen behind it from the accessibility tree, so wait for "Quick add.*" and close the sheet before asserting
  on the screen. A plain `launchApp` without `RCT_jsLocation` shows "No script URL provided"; use the sign-in
  subflow. Maestro `takeScreenshot` files land in the `--test-output-dir`, not the working directory.
- **Secret exposure:** while locating the fixture password, a grep of `db/seeds/005_dev_fixtures.sql` printed its
  comment lines, which contain the dev fixture password, into the agent's session. It is the public dev seed password,
  not a production secret; nothing was written to the repo or the board.
- **Photo upload:** `POST ai/food-photo` returned 500 from curl and timed out once in the app, then worked twice in
  the app a few minutes later, so the local Cloudinary upload is intermittent from this network rather than broken.
- The fixture member was left on scenario `clean`; every "QA " meal, the two photo and re-logged "Grilled chicken…"
  meals and the 8:18 PM test session were deleted.
