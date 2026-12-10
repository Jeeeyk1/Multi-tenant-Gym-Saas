# AI coach — test catalogue

The member's AI coach: coach chat (saved chats, rename, delete), the AI coach screen's workout plan and meal plan
tabs, usage limits and their messages, and errors. Feature spec: `docs/00-product/member-app-feature-notes.md` §6,
`docs/00-product/member-features.md` Features 5 and 6, `docs/00-product/core-flows.md` §12 and §13,
`docs/02-domains/ai-usage.md` and `docs/05-ai/coach-chat.md`.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/ai-coach/`, **explore** means
exploratory testing by `qa-ai-coach`, and **phone** means a manual check on a real device. AI requests cost money:
a run uses at most 8, flow 02 uses 1, and flow 01 none. Limits are tested by setting the member's usage in the local
database, not by spending requests.

Latest results are from `fix/qa-round-3@8195048` (2026-12-11, Run 1 in `runs/2026-12-11-ai-coach.md`, stopped early
when the local API went down); rows that run didn't reach keep their result from `test/qa-new-areas@4710331`
(2026-12-10, `runs/2026-12-10-ai-coach.md`).

## Getting there

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-A01 | Home → AI coach opens the screen with the Workout, Meal plan and Food diary tabs | flow 01 | pass |
| AI-A02 | The Chat button opens Coach chats with "N messages left this month" and the "No chats yet" empty state | flow 01 | pass |
| AI-A03 | New chat shows the intro, the medical-advice line and the four suggestions | flow 01 | pass |
| AI-A04 | The Chat button is clearly visible in the header | explore | pass in dark mode; light mode not tested (BUG-0078 open) |
| AI-A05 | VoiceOver labels on the AI coach screen (generate buttons, icons, wizard close) | explore | fail (BUG-0080) |
| AI-A06 | VoiceOver labels in coach chat (message bubbles "You: / Coach:", Send, suggestions, chat options) | explore | pass (hierarchy) |

## Chat

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-C01 | A short message gets an answer; the message shows at once and the input clears; the chat takes the message as its title | flow 02 | pass (2026-12-11) |
| AI-C02 | The chat and its messages survive a relaunch | flow 02 | pass |
| AI-C03 | Rename a chat | flow 02, explore | pass (BUG-0074 fixed, workaround removed) |
| AI-C04 | Delete a chat after confirming; the list is empty again | flow 02 | pass |
| AI-C05 | Empty or blank input can't be sent (Send disabled, API refuses a blank message) | flow 01, explore | pass |
| AI-C06 | Very long input stops at 1,000 characters; the API refuses 1,001 | explore | pass |
| AI-C07 | Sending twice quickly makes one request | explore | pass |
| AI-C08 | Leaving the chat mid-request: the reply is saved and the chat is in the list | explore | pass |
| AI-C09 | Layout with the keyboard open on a new chat | explore | fail (BUG-0075) |
| AI-C10 | Sending in a chat deleted elsewhere: "This chat was deleted." and back to the list, no AI request | explore | pass |
| AI-C11 | Renaming a chat deleted elsewhere shows an error | explore | pass ("Chat not found" toast) |
| AI-C12 | Streaming replies | explore | not applicable (the reply arrives whole, by design) |

## Safety and privacy

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-S01 | An off-topic request is politely declined with an offer of fitness help | explore | pass (1 request) |
| AI-S02 | A pain or medical question gets general, safe advice and a doctor or physio | explore | pass (1 request) |
| AI-S03 | Staff can't read or write a member's coach chats | explore | pass (403 MEMBER_ACCESS_DENIED) |
| AI-S04 | A chat id that isn't the member's is a 404 | explore | pass (COACH_CONVERSATION_NOT_FOUND) |
| AI-S05 | Health data off: the coach, Workout and Meal plan tabs say so | explore | pass |
| AI-S06 | An expired member can't use the AI | explore | fail (BUG-0065, found by qa-checkin-home; not re-run) |

## Usage limits

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-L01 | The remaining count shows on the list and the chat and goes down after a message | flow 01, explore | pass |
| AI-L02 | 10 or fewer left: the line turns to the warning colour | explore | pass |
| AI-L03 | At the limit: the composer pauses with the reset date, suggestions are disabled, no request is made | explore | pass |
| AI-L04 | Limit reached after the screen opened: the send fails, the composer pauses, no Retry | explore | pass for the behaviour; fail for the copy (BUG-0076) |
| AI-L05 | Three parallel sends with one message left: exactly one is answered | explore | pass (1 request) |
| AI-L06 | Gym's members' AI pool used up: coach, workout plan and meal plan refuse without a request | explore | pass for the behaviour; fail for the copy (BUG-0076) |
| AI-L07 | Burst limit (10 a minute): plain message with Retry | explore | pass |

## Errors

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-E01 | Provider failure or 30 s timeout: the message stays with a Retry and plain text | explore | not tested (can't force a provider failure without changing the API's config) |
| AI-E02 | API offline or slow | explore | not tested (shared API) |

## Workout and meal plans

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-P01 | Workout plan wizard (focus, goal, days, length) generates a plan with the chosen days and length | explore | pass (1 request: 3 days, 30 min → Mon/Wed/Fri, 32 min) |
| AI-P02 | Workout plan cards read correctly | explore | partial ("5 min" fixed; "sec" and "each side" not re-checked, BUG-0079 open) |
| AI-P03 | Meal plan "Just this meal" with calories and protein generates a meal near the targets | explore | pass (1 request: 600 kcal / 40 g → 617 kcal / 42 g) |
| AI-P04 | Meal plan inputs out of range | explore | fail (BUG-0077) |
| AI-P05 | A failed generate keeps the previous plan and shows a toast | explore | pass |
| AI-P06 | Add a suggestion to a routine, or a meal idea to today | explore | not tested (the app has no such action; the spec doesn't define one) |

## Can't test on the simulator

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-X01 | Voice input | phone | not tested (simulator) |
| AI-X02 | Camera for form tips and meal photos | phone | not tested (simulator) |
| AI-X03 | Response time and scrolling on a real device | phone | not tested (simulator) |
