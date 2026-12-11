# Nutrition and calendar test runs — 2026-12-11

## Run 1: UX round 1

- **Build:** `ux/round-1@4185c1b` (not merged; Metro on 9005 from this worktree, API on 9001)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (UDID 85FFD9D4…; a second agent used the other simulator)
- **Who:** QA agent covering workouts, overload-badges, nutrition-calendar and ai-coach, 2026-12-11 from 07:45 Manila time

### Scripted flows

| Flow | Scenario | Result |
|------|----------|--------|
| 01-quick-add | clean | pass |

No flow changes were needed. No AI requests (Quick add only).

### UX round checks

| Check | Result |
|-------|--------|
| Quick add "QA lunch" 2,300 kcal / 150 g: Nutrition and Home totals; calendar Nutrition tab marks Dec 11 "on target" | pass |
| Calendar Nutrition legend (On target, Almost, Off target, Logged, no target) in dark and light | pass |
| Nutrition, Log a meal sheet (Snap it, Describe it, Quick add, Eat it again) and Quick add in light mode and at XXL | pass ("Describe it" wraps to two lines at XXL) |
| AI coach Meal plan → "Log meals in Nutrition" opens Nutrition; Back returns | pass (in the ai-coach run) |
| Delete the QA meal; totals back to 0 | pass |

### Bugs found

None.
