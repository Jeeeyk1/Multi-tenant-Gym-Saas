# Nutrition and progress calendar test runs — 2026-12-10 (re-test)

## Run 1: re-test of BUG-0027, BUG-0028 and BUG-0033 on the unmerged fix branch

- **Build:** `fix/qa-round-2@29a44c3` (not merged; debug build, Metro on port 9005 serving this worktree, API on
  this branch)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (device time zone Asia/Manila, same as the dev gym)
- **Who:** `qa-nutrition-calendar` agent, 03:35 to 04:00 Manila time

Scenario `clean`. Ad-hoc flows are in `.qa-output/nc-1210/`. Changes "made elsewhere" were made through the API
(`POST` and `DELETE food-logs`) while the app was open. AI calls used: none.

### Scripted flows

| Flow | Result |
|------|--------|
| 01-quick-add | pass |

### Bug re-tests

| Check | Bug | Result |
|-------|-----|--------|
| Nutrition open with 520 kcal eaten; a 2000 kcal meal added via the API within the minute; Eat it again (520): the card says "This puts you 730 kcal over today.", the toast "Meal logged · 730 kcal over today", the day card 730 kcal over | BUG-0033 | pass |
| The reverse: that meal deleted via the API, then Eat it again: card "750 kcal left", toast "750 kcal left today", day card 750 left; the list no longer shows the deleted meal | BUG-0033 | pass |
| Quick add 100 kcal after a 1000 kcal meal was added via the API: toast "350 kcal over today" matches the day card | BUG-0033 | pass |
| Pull to refresh on Nutrition after a meal was added via the API (totals and list update), and after one was deleted; Home's today card agrees afterwards; also on Yesterday | BUG-0033 | pass |
| `POST leaderboard/submissions` with photoUrl (a) an outside https link, (b) our cloud, another user's folder `gyms/<gymId>/leaderboard/<otherUserId>/x.jpg`, (c) the old shared folder `gyms/<gymId>/leaderboard/x.jpg`: 422 `PR_PHOTO_NOT_ALLOWED`, no row saved. Also refused: a sibling-prefix folder, a `../` path, `http://` | BUG-0027 | pass |
| (d) The member's own folder: 201 `PENDING`; the stored URL drops an added query and fragment | BUG-0027 | pass |
| App: Train > Leaderboard > + > Barbell curl 41 kg × 5 > Gallery photo > Submit: the photo is uploaded to the member's own folder and the submission is saved `PENDING` | BUG-0027 | pass |
| Code: `uploadImage` takes `maxSize`; food and PR uploads pass 1600, the logo 400. A 2400×1601 JPEG uploaded via `leaderboard/photos` and via `ai/food-photo` (upload only, no AI) is stored at 1600×1067 | BUG-0028 | pass (logo by code only) |

### Exploration around the fixes

| Area | Check | Result |
|------|-------|--------|
| Eat it again, earlier day | Yesterday: the card has no "kcal left" line; the toast says "Meal added to yesterday." and yesterday's totals update | pass |
| Estimate card | A meal added elsewhere while the add sheet is already open: the card says "870 kcal over" while the toast and day card then say 1,870 over | finding, noted on BUG-0033 (the card refreshes when the sheet opens, not later; the toast is right) |
| Leaderboard accessibility | The + (Submit PR) button reads only as an icon glyph; Camera and Gallery read with glyphs | fail (BUG-0038) |
| Photo upload | A 2.5 MB photo via curl: 500, Cloudinary "Request Timeout" after about 5 s; files under about 2 MB upload | environment (network), not filed |
| Text and photo estimates, meal idea | | not tested (not needed; no AI calls used) |
| Camera, haptics, notifications, HealthKit, real-device performance | | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0038 | low | Leaderboard: the Submit PR (+) button has no label, and Camera/Gallery are read with icon glyphs |

### Board updates

BUG-0027, BUG-0028 and BUG-0033 set to fixed (fixed in the PR from `fix/qa-round-2`, 29a44c3, not merged yet), with
the re-test notes.

### Notes

- **Flow fixes (test-only):** the member's Train tab doesn't always switch on the first tap right after the badge
  popup subflow; a `waitForAnimationToEnd` before tapping helps. The photo picker can take a few seconds to appear
  after tapping Gallery, so wait for "Photos" before asserting. The Submit PR button has no label (BUG-0038), so the
  flow taps it by point. The run's shell is zsh: split id lists with `${=IDS}` when looping.
- **Cleanup:** every "QA " meal (today and yesterday) and all three test PR submissions were deleted, and the member
  was re-seeded with scenario `clean`. Three test photos stay in the dev Cloudinary account (two in the member's PR
  folder, one in its food-logs folder); there is no member endpoint to delete them.
- **Secrets:** none printed. The sign-in token was kept in a mode-600 file in the session scratchpad and deleted
  after the run; the Cloudinary cloud name came from a stored logo URL in the local database.

## Run 2: re-test of BUG-0032 (optional carbs and fat in Quick add) on the unmerged fix branch

- **Build:** `fix/qa-round-2@31c422c` (app code as of `e9e1911`; 31c422c adds docs and agent files only; not
  merged; debug build, Metro on port 9005 serving this worktree, API on this branch)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (device time zone Asia/Manila, same as the dev gym)
- **Who:** `qa-nutrition-calendar` agent, 14:45 to 15:15 Manila time

Scenario `clean`; member METRIC, 84 kg. Ad-hoc flows are in `.qa-output/nc-1210c/`. AI calls used: none.

### Scripted flows

| Flow | Result |
|------|--------|
| 01-quick-add | pass |

### Bug re-tests

| Check | Bug | Result |
|-------|-----|--------|
| Quick add shows Carbs and Fat fields (g) and the line "Only calories are needed. Add the others if you know them." | BUG-0032 | pass |
| A meal with a name and calories only (400 kcal) logs | BUG-0032 | pass |
| 500 kcal, protein 30, carbs 45.5, fat "12,5": Edit meal shows Carbs 45.5 and Fat 12.5; the Nutrition day card and Home's Today card show carbs 46/283 g and fat 13/64 g | BUG-0032 | pass |
| The same meal's row shows "P 30 g" only, as it does for every meal (AI estimates too) | BUG-0032 | finding (by design; carbs and fat are seen in Edit meal and the totals) |
| Carbs 10000, and separately fat 10000: "Up to 9,999.9 g per meal." and Log it disabled | BUG-0032 | pass |
| Carbs 9999.9 with fat "9999,9": no message, Log it enabled, the meal saves | BUG-0032 | pass |
| Accessibility tree: the inputs read "Carbs" and "Fat", the caption reads as text, no icon glyphs | BUG-0032 | pass |

### Exploration around Quick add

| Area | Check | Result |
|------|-------|--------|
| Decimals | Carbs 12.55 is stored as 12.6 (one decimal, like the API) | pass |
| Decimals | A lone "." in Carbs saves the meal with no carbs, no error | pass |
| Required fields | Calories filled in and no name: Log it is disabled while the caption says only calories are needed, and nothing says a name is missing (2 of 2) | fail (BUG-0044) |
| Today card | The Carbs bar is drawn in the gym's near-black secondary colour and can barely be seen on the dark card (Nutrition and Home) | fail (BUG-0045) |
| Today card | Totals over 9,999 g print "10058/283 g" without a thousands separator (kcal uses one) | finding, not filed (needs an unrealistic day) |
| Text and photo estimates, meal idea | | not tested (not needed; no AI calls used) |
| Camera, haptics, notifications, HealthKit, real-device performance | | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0044 | low | Quick add: the caption says "Only calories are needed", but Log it stays disabled until a meal name is typed, with no hint why |
| BUG-0045 | low | Today card (Nutrition and Home): the Carbs progress bar is near-black on the dark card and can barely be seen |

### Board updates

BUG-0032 set to fixed (fixed in PR #91 from `fix/qa-round-2`, e9e1911, not merged yet), with the re-test notes.

### Notes

- **Flow fixes (test-only):** on an open sheet, `tapOn: "Close"` matches the full-screen backdrop first and leaves
  the sheet open; use `index: 1`. Opening Log a meal straight after a save can miss while the toast animates; a
  `waitForAnimationToEnd` and a wait for "Quick add.*" first fix it. `takeScreenshot` with an absolute path failed,
  so screenshots were taken with `xcrun simctl io <udid> screenshot`.
- **Cleanup:** all five "QA " meals were deleted in the app and the member was re-seeded with scenario `clean`.
- **Secrets:** none printed. The password went to Maestro through `db/qa/with-fixture-env.sh` only; no
  `commands.json` was read.

## Run 3 (integrator, ad-hoc flow)

- **Build:** `fix/qa-round-2` after 31c422c, iPhone 17 Pro simulator (iOS 26.4).
- **BUG-0044:** pass. Quick add shows "A name and calories are all you need. Add the others if you know them."
