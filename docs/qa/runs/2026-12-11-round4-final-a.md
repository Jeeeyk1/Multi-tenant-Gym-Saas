# QA round 4, final regression (a) — 2026-12-11

## Run 1: scripted flows at default size on `fix/qa-round-4` (not merged)

- **Build:** `fix/qa-round-4@9bbf691` (debug build, Metro on port 9005 serving the worktree, API on 9001)
- **Device:** iPhone 17 Pro simulator, iOS 26.4, dark mode, text size `large` (the default). The second simulator
  was used by another QA agent at the same time.
- **Who:** QA agent following `qa-workouts`, `qa-overload-badges`, `qa-nutrition-calendar` and `qa-ai-coach`,
  2026-12-11
- **Account:** fixture member in gym `DEVGYM`
- **AI requests:** 1 of the 1 allowed (ai-coach/02's chat message; one `coach_chat` row in `ai_usage_log`).

Why this run: the shared `Button`, `PrimaryButton`, `ScreenHeader`, `SlideToConfirm` and a `TextInput` wrapper
changed at accessibility sizes only, and Swap moved to the top-right corner of the AI coach carousel card. This run
checks that the scripted flows still pass at the default size. Scripted flows only; no exploration.

Test data: scenarios `overload-silver-ready` (before overload-badges/01) and `clean` (before
nutrition-calendar/01). Before the ai-coach flows the member had no coach chats at all, so nothing had to be deleted
from the local database.

### Scripted flows

| Flow | Result |
|------|--------|
| workouts/01-create-routine | pass |
| workouts/02-log-sets-and-finish | pass |
| workouts/03-history | pass |
| workouts/04-empty-workout-discard | pass |
| overload-badges/01-silver-streak (scenario `overload-silver-ready`) | pass |
| nutrition-calendar/01-quick-add (scenario `clean`) | pass |
| ai-coach/01-open-coach | pass |
| ai-coach/02-chat-message (1 AI request) | pass |

8 of 8 passed on the first run. No reruns, and no flow needed a selector change.

### Not covered

- **AI coach carousel Swap position:** no scripted flow opens the Workout tab's exercise cards or taps Swap, so the
  move to the card's top-right corner wasn't checked by this run (out of scope: no exploration, and Swap would be an
  AI request).

### Bugs

None filed.

### Clean-up

No "QA" routines, meals or coach chats remain. The member was left on scenario `clean`, dark mode, text size
`large`. Screenshots were deleted.
