# Overload, deload weeks and badges test runs — 2026-12-08

## Run 1: setup and first flow

- **Build:** `test/qa-overload-badges` (on `fix/workouts-qa-round-1`)
- **Device:** iPhone 17 Pro simulator, iOS 26.4
- **Who:** integrating session, while writing `db/qa/scenarios.ts` and flow 01

| Check | Scenario | Result |
|-------|----------|--------|
| `scenarios.ts --list` prints every scenario and what it expects | — | pass |
| Seeding saves one session a week through the API; the overload results are BASELINE, then IMPROVED for chest and quadriceps each week | overload-silver-ready | pass |
| Seeding awards Level Up (Bronze), as the 3-week streak qualifies | overload-silver-ready | pass |
| Flow 01: beat both lifts this week; the summary shows "Beat last time · New best: 50 kg" and "… 80 kg" | overload-silver-ready | pass |
| Momentum (Silver) is awarded by the API on save; Level Up is kept | overload-silver-ready | pass |
| The new-badge popup appears right after the workout (Train or Home) | overload-silver-ready | fail (BUG-0014) |
| The new-badge popup appears after relaunch, with Equip and Later | overload-silver-ready | pass |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0014 | medium | A badge earned by saving a workout isn't shown until the app is relaunched |

## Run 2: full pass

- **Build:** `test/qa-overload-badges@c011625` with uncommitted QA setup (on `fix/workouts-qa-round-1`, PR #76)
- **Device:** iPhone 17 Pro simulator, iOS 26.4
- **Who:** `qa-overload-badges` agent

Each check seeds its scenario right before it, then relaunches the app. Ad-hoc flows are in `.qa-output/flows/`.

| Check | Scenario | Result |
|-------|----------|--------|
| Flow 01: beat both lifts; summary shows "Beat last time · New best: 50 kg" and "… 80 kg" | overload-silver-ready | pass |
| Momentum (Silver) awarded on save; Level Up kept | overload-silver-ready | pass |
| New-badge popup after relaunch; Equip equips Momentum and marks it seen | overload-silver-ready | pass |
| New-badge popup: Later marks it seen, leaves it unequipped, and doesn't come back on relaunch | overload-bronze-ready | pass |
| Two badges at once: one popup (the newest), closing it marks both seen | nutrition-silver-ready | pass (as designed) |
| Badges screen: earned and locked badges, category counts, tier rims, progress ("4 of 8 weeks") | overload-silver-ready | pass |
| Badge detail sheet: tier, rule, progress, earned date, rarity, Equip in category | overload-silver-ready | pass |
| Badge detail sheet: medal glyphs exposed to VoiceOver as unlabelled text | overload-silver-ready | fail (BUG-0016) |
| Badge detail sheet: Legendary aura overlaps the category and tier line | overload-silver-ready | fail (BUG-0017) |
| Equip one per category: Level Up replaces Momentum in Strength; On Target replaces Unstoppable in Consistency | overload-silver-ready, nutrition-bronze-ready | pass |
| Celebration: equal to last time (40 × 8) shows nothing | overload-bronze-ready | pass |
| Celebration: heavier (42.5 × 8) shows "Great job! … New best: 42.5 kg" | overload-bronze-ready | pass |
| Celebration: a heavier second set (45 × 8) doesn't celebrate again | overload-bronze-ready | pass |
| Celebration: volume only (60 × 25 vs 3 × 60 × 8) shows "+60 kg volume" | overload-bronze-ready | pass |
| Celebration: first-ever exercise (Dumbbell Bicep Curl) shows nothing | overload-bronze-ready | pass |
| Summary: improved lines per exercise, "New baseline …" line, totals (2620 kg) | overload-bronze-ready | pass |
| History detail: "Beat last time · …" notes and "New baseline: next time is compared with this" | overload-bronze-ready | pass |
| Level Up (Bronze) on save; the first-time muscle (biceps) is skipped | overload-bronze-ready | pass |
| Badge earned by saving a workout shown without relaunch | overload-bronze-ready, -gold-ready, -partial | fail (BUG-0014) |
| Deload: mark this week from Train; card says the streak is paused; Undo removes it | overload-bronze-ready | pass |
| Deload: mark last week asks first; card then shows "Next deload available from December 28" | overload-bronze-ready | pass |
| Deload limit: with a deload 2 weeks ago the card offers no buttons and gives the next date | deload-recent | pass |
| Deload limit: a mark refused by the API (week added elsewhere) shows "You can take one deload week every 4 weeks" and refreshes the card | clean + a DB-inserted deload | pass |
| Progress calendar Workouts tab: deload week shaded (Nov 30 to Dec 6), today marked "beat last time" | overload-bronze-ready | pass |
| A deload week pauses the streak: 3 of 4 weeks after beating both | overload-deload-pause | pass |
| A missed week resets the streak (2 of 4); Level Up kept | overload-broken | pass |
| A week where only one muscle group improved doesn't count; beating both next week gives 1 week and Level Up | overload-partial | pass |
| Relentless (Gold) after 8 weeks; Level Up and Momentum kept; popup after relaunch | overload-gold-ready | pass |
| On Target (Bronze) on logging a meal (Quick add) | nutrition-bronze-ready | pass |
| Dialed In (Silver) with On Target on logging a meal | nutrition-silver-ready | pass |
| Badge earned by logging a meal shown without relaunch | nutrition-bronze-ready, -silver-ready | fail (BUG-0014) |
| A month with 2 on-target weeks earns nothing | nutrition-almost | pass |
| 5-week month: 3 good weeks earn nothing, 4 earn On Target (API needs 75%) | nutrition-almost + DB-added weeks | pass (spec question, see notes) |
| A month on the calorie target but under the protein target earns On Target | nutrition-bronze-ready + DB-lowered protein | fail (BUG-0015) |
| Earned nutrition badges kept after a missed month | — | not tested (needs a month of history after the badge; scenarios wipe badges) |
| Haptics, notifications, HealthKit, camera, real-device performance | — | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0015 | high | Nutrition badges also require the protein target, so a month on the calorie target earns nothing |
| BUG-0016 | low | Badge detail sheet: the medal's icon and flame glyphs are exposed to VoiceOver as unlabelled text |
| BUG-0017 | low | Badge detail sheet: the Legendary aura overlaps the category and tier line |

BUG-0014 updated: the meal path is confirmed in-app (2 of 2), and the workout path reproduced again.

### Notes

- Spec question (not filed): §5 says a month is consistent with "at least 3 of its 4 weeks". The API counts the
  weeks starting in the month and needs 75% of them, so a 5-week month needs 4.
- The deload refusal toast ends with "(Ref: …)". That's the app-wide `formatApiError` convention, so it's not filed;
  a business-rule refusal might read better without it.
- Seen outside this area: on Train, content scrolls behind the status bar with no backdrop.
- Test setup: a screenshot loop that wrote PNGs inside the repo made Metro show "Refreshing…" (it watches the repo).
  Write rapid frames outside the repo.
- Environment: during a ~2-hour host gap the XCTest automation session crashed SpringBoard and FitOps together
  (crash in XCTAutomationSupport, not app code). An in-progress workout was saved at that moment with only its ticked
  sets. Not reproduced and not filed.
- Flow notes: Maestro's hierarchy check is too slow to catch the 2.5 s celebration reliably; use a screenshot loop.
  The hierarchy is slow (about 60 s) on screens with animated Legendary flames. A weight typed right after "Add N
  exercises" can be lost while the picker closes; wait for "Finish workout" first.
- Test data: some checks changed scenario meals or deload weeks directly in the local DB (noted per check). The
  fixture member was left on scenario `clean`, with Unstoppable re-equipped and the ad-hoc "QA …" meals deleted.

## Run 3: re-test after the fixes for BUG-0014, BUG-0016 and BUG-0017

- **Build:** `test/qa-overload-badges` (uncommitted at test time)
- **Device:** iPhone 17 Pro simulator, iOS 26.4
- **Who:** integrating session

| Check | Scenario | Bug | Result |
|-------|----------|-----|--------|
| Flow 01: the summary shows no popup; after Done, "New legendary badge · Momentum" appears on Train; Later dismisses it | overload-silver-ready | BUG-0014 | pass |
| Log a meal ("Eat it again" → Log it): no popup over Nutrition; back on Home, "On Target" is announced; awarded in the database | nutrition-bronze-ready | BUG-0014 | pass |
| Badges grid: no icon-glyph elements in the accessibility tree; names under Legendary medals clear the glow; the equipped checkmark sits on the medal | overload-silver-ready | BUG-0016, BUG-0017 | pass |
| Badge detail sheet (Getting Started, Legendary): no icon-glyph elements; the "Consistency" line clears the glow | overload-silver-ready | BUG-0016, BUG-0017 | pass |
| New-badge popup layout with the extra space under rare medals | overload-silver-ready | BUG-0017 | pass |
| Workouts flows 01–04 (regression) | — | — | pass (4/4) after a selector fix in flow 03: history rows now say "1 minute" (BUG-0010), so the flow matches `minutes?` |
| Overload flow 01 (now asserts the popup) | overload-silver-ready | — | pass |

Not checked: VoiceOver by ear, and the Home weigh-in button label (fixed for BUG-0016's related note).
The scenario meal is now described as "QA scenario meal", because it shows in "Eat it again".

## Run 4: re-test after the code-review fixes

- **Build:** `test/qa-overload-badges` (uncommitted at test time)
- **Device:** iPhone 17 Pro simulator, iOS 26.4
- **Who:** integrating session

| Check | Scenario | Result |
|-------|----------|--------|
| Scenario guard: a remote `QA_API_URL` is refused; a `DATABASE_URL` with `?host=` pointing elsewhere is refused; a missing password stops before anything is wiped | — | pass |
| Deload weeks are seeded before workouts; meals only before today, in one transaction | overload-deload-pause, nutrition-silver-ready | pass |
| Marking last week as a deload week pauses the streak and awards Level Up; the popup shows (that toast has no Undo, so it doesn't hold the popup) | deload-unlocks-bronze (new) | pass |
| The popup waits while an action toast or a sheet is open | — | not tested (no path in the app awards a badge while an Undo toast or sheet is up; covered by code review) |
| Badges grid and equipped slots: labels line up across mixed rarities, the glow stays clear, no icon glyphs | — | pass |
| An Epic medal has room above for its glow | — | not tested (every earned badge is Legendary in the dev gym) |
| Sheets: open, close by backdrop or swipe, reopen at once, QR | — | pass |
| Overload flow 01 (popup on Train after Done) | overload-silver-ready | pass |
| Meal badge: no popup over Nutrition; On Target on Home | nutrition-bronze-ready | pass |
| Workouts flows 01–04 | — | pass (4/4) after centring "View all" in flow 03, which sat behind the floating tab bar on the shorter Train screen |
