# Regression pass — 2026-12-11

## Run 1: workouts, overload-badges and nutrition-calendar after QA round 3 fixes (not merged)

- **Build:** `fix/qa-round-3@d154133` (debug build, Metro on port 9005 serving the worktree, API on 9001 on the branch,
  migration 0074 applied)
- **Device:** iPhone 17 Pro simulator ("FitOps UX"), iOS 26.4
- **Who:** regression agent, following the `qa-workouts`, `qa-overload-badges` and `qa-nutrition-calendar` agents
- **Account:** fixture member, gym `DEVGYM`
- **Why:** changes under these areas since their last runs: the shared bottom Sheet (button taps with the keyboard
  open), an `Idempotency-Key` on meal logs and meal estimates, the member stack's back button and title, the status
  bar style, Text line-height, and weight and nutrition formatting.

### Scripted flows

| Flow | Scenario | Result |
|------|----------|--------|
| workouts/01-create-routine | as found | pass |
| workouts/02-log-sets-and-finish | as found | pass |
| workouts/03-history | as found | pass |
| workouts/04-empty-workout-discard | as found | pass |
| overload-badges/01-silver-streak | `overload-silver-ready` | pass |
| nutrition-calendar/01-quick-add | `clean` | pass |

No flow needed a selector change.

### Quick checks

| Check | Result |
|-------|--------|
| Quick add "QA regress A" (600 kcal, 40.5 g protein), tapping Log it with the keyboard still open: logs on the first tap; Nutrition shows 1,710 kcal left, protein 41/151 g | pass |
| Eat it again re-logs the meal; totals 600 → 1,200 kcal; two separate meals, no duplicate | pass |
| Edit meal: calories 600 → 300, Save changes tapped with the keyboard open; "Meal updated."; totals 1,200 → 900 kcal | pass |
| Progress calendar, Nutrition tab: today marked off target, "On target 0 of 1 logged day", legend readable | pass |
| Progress calendar, Workouts tab: "No workouts this month" (scenario `clean`), legend readable | pass |
| Finished workout in history (flow 03): header "Workout" with back, "Today · 6:23 AM – 6:23 AM", "40 kg × 8", "New baseline" note | pass |
| Workout summary (flows 02, overload 01): "Beat last time · New best: 50 kg / 80 kg", Done lands on Train, Momentum popup after Done | pass |
| Badges screen: header "Badges", "9 of 29", equipped row, earned and locked badges with progress bars | pass |
| Text clipping or line-height problems on the screens above | none seen |
| AI requests | none made (no photo or text estimate, no meal idea) |

### Bug re-tests

| Check | Bug | Result |
|-------|-----|--------|
| curl as the member: POST food-logs twice with the same `Idempotency-Key` and body → 201 twice, identical body, one meal; a new key → a second meal with a new id; a malformed key → 422 `IDEMPOTENCY_KEY_INVALID` | BUG-0011 | pass (fixed, meal logs; AI and insights routes not re-tested in this run) |
| Chat General: send a message, keep the keyboard open, long-press it straight away → the keyboard closes and the actions sheet (Delete message) is fully visible; Delete removes it | BUG-0095 | pass (fixed) |

### Notes

- Protein is shown in whole grams (40.5 g shows as 41 g in the meal row and total), and workout volume has no thousands
  separator ("1040"), unlike kcal ("1,710"). Neither changed in this round, so neither was filed as a regression.
- Metro's "Refreshing..." banner appeared once over the Badges header (a dev reload); a fresh screenshot showed the
  header normally.
- Cleanup: the "QA regress A" and "QA idem test" meals deleted through the API; the "QA regress 0095" chat message
  deleted in the app; the workouts flows removed "QA Push day"; screenshots deleted. Scenario `clean` was seeded
  after the workouts and overload flows (before the nutrition flow) and nothing created since remains, so the member is
  on `clean`. It wasn't re-seeded at the end because the AI coach agent was still running on the other simulator.

### Bugs found

None.
