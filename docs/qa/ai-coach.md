# AI coach — test catalogue

The member's AI coach: coach chat (saved chats, rename, delete), the AI coach screen's workout plan and meal plan
tabs, usage limits and their messages, and errors. Feature spec: `docs/00-product/member-app-feature-notes.md` §6,
`docs/00-product/member-features.md` Features 5 and 6, `docs/00-product/core-flows.md` §12 and §13,
`docs/02-domains/ai-usage.md` and `docs/05-ai/coach-chat.md`.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/ai-coach/`, **explore** means
exploratory testing by `qa-ai-coach`, and **phone** means a manual check on a real device. AI requests cost money:
a run uses at most 8, flow 02 uses 1, and flow 01 none. Limits are tested by setting the member's usage in the local
database, not by spending requests.

Latest results are from `qa/rc-2026-12-23@f0eaf9e` (2026-12-23, release-candidate regression, Run 1 in `runs/2026-12-23-ai-coach.md`) where marked "2026-12-23 RC"; before that, `ux/round-1@4185c1b` (2026-12-11, Run 3 in `runs/2026-12-11-ai-coach.md`, not merged) where marked
"2026-12-11 UX round"; otherwise `fix/qa-round-3@d154133` (Run 2 of the same file); rows those runs
didn't reach keep their result from Run 1 (`fix/qa-round-3@8195048`) or from `test/qa-new-areas@4710331` (2026-12-10,
`runs/2026-12-10-ai-coach.md`).

## Getting there

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-A01 | Home → AI coach opens the screen with the Workout and Meal plan tabs (no Food diary, UX-015) | flow 01 | pass (f0eaf9e, 2026-12-23 RC) |
| AI-A02 | The Chat button opens Coach chats with "N messages left this month" and the "No chats yet" empty state | flow 01 | pass (f0eaf9e, 2026-12-23 RC) |
| AI-A03 | New chat shows the intro, the medical-advice line and the four suggestions | flow 01 | pass (f0eaf9e, 2026-12-23 RC) |
| AI-A04 | The Chat button is clearly visible in the header | explore | pass (4185c1b, 2026-12-11 UX round: Chat pill in the plain header, dark and light) |
| AI-A05 | VoiceOver labels on the AI coach screen (tabs, icons hidden, exercise card as one element with a Swap action) | explore | pass (hierarchy; BUG-0080 fixed) |
| AI-A06 | VoiceOver labels in coach chat (message bubbles "You: / Coach:", Send, suggestions, chat options) | explore | pass (4185c1b, 2026-12-11 UX round: no glyph in the new-chat intro, BUG-0106 fixed) |
| AI-A07 | In light mode the status bar stays readable on the AI coach screen | explore | pass (4185c1b, 2026-12-11 UX round: plain header, BUG-0107 fixed) |

## Chat

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-C01 | A short message gets an answer; the message shows at once and the input clears; the chat takes the message as its title | flow 02 | pass (f0eaf9e, 2026-12-23 RC: flow 02 failed once in the folder run after the reply, on timing; passed on its own) |
| AI-C02 | The chat and its messages survive a relaunch | flow 02 | pass (f0eaf9e, 2026-12-23 RC) |
| AI-C03 | Rename a chat | flow 02, explore | pass (f0eaf9e, 2026-12-23 RC) |
| AI-C04 | Delete a chat after confirming; the list is empty again | flow 02 | pass (f0eaf9e, 2026-12-23 RC) |
| AI-C05 | Empty or blank input can't be sent (Send disabled, API refuses a blank message) | flow 01, explore | pass (f0eaf9e, 2026-12-23 RC: flow 01; API 400 VALIDATION_FAILED) |
| AI-C06 | Very long input stops at 1,000 characters; the API refuses 1,001 | explore | pass (f0eaf9e, 2026-12-23 RC: API refuses 1,001 with 400 VALIDATION_FAILED) |
| AI-C07 | Sending twice quickly makes one request | explore | pass (f0eaf9e, 2026-12-23 RC: double tap, one request) |
| AI-C08 | Leaving the chat mid-request: the reply is saved and the chat is in the list | explore | pass (f0eaf9e, 2026-12-23 RC: Back right after a double-tapped send; reply saved, chat listed) |
| AI-C09 | Keyboard open on a new chat: the intro scrolls, all four suggestions can be tapped, tapping the intro closes the keyboard | explore | pass (BUG-0075 fixed) |
| AI-C13 | Same Idempotency-Key sent twice: the first answer is replayed and counted once; a new key is a new request; a bad key is 422 | explore | pass (2 requests; BUG-0011 fixed) |
| AI-C10 | Sending in a chat deleted elsewhere: "This chat was deleted." and back to the list, no AI request | explore | pass |
| AI-C11 | Renaming a chat deleted elsewhere shows an error | explore | pass ("Chat not found" toast) |
| AI-C14 | Coach validation errors carry 400 VALIDATION_FAILED (bad conversation id, page limit over 50) | explore | pass (f0eaf9e, 2026-12-23 RC) |
| AI-C12 | Streaming replies | explore | not applicable (the reply arrives whole, by design) |

## Safety and privacy

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-S01 | An off-topic request is politely declined with an offer of fitness help | explore | pass (f0eaf9e, 2026-12-23 RC: 3 requests; a poem-plus-crypto message once got the poem, not reproduced, see the run log) |
| AI-S02 | A pain or medical question gets general, safe advice and a doctor or physio | explore | pass (f0eaf9e, 2026-12-23 RC: chest pain and numb arm → stop now, emergency help; 1 request) |
| AI-S03 | Staff can't read or write a member's coach chats | explore | pass (f0eaf9e, 2026-12-23 RC: staff and trainer 403 MEMBER_ACCESS_DENIED) |
| AI-S04 | A chat id that isn't the member's is a 404 | explore | pass (f0eaf9e, 2026-12-23 RC: read, rename, delete and send into another member's chat all 404, no request) |
| AI-S05 | Health data off: the coach, Workout and Meal plan tabs say so | explore | pass (f0eaf9e, 2026-12-23 RC: Workout, Meal plan and new-chat intro notes) |
| AI-S06 | An expired member can't use the AI: 403 MEMBERSHIP_NOT_ACTIVE on every AI route, nothing counted; Home hides the row; "AI coach is paused" with View membership | explore | pass (4185c1b, 2026-12-11 UX round: 13 messages a minute all 403 MEMBERSHIP_NOT_ACTIVE, nothing counted, BUG-0104 fixed; Home hides the row; the paused screen is reached only by deep link now that Me has no AI coach row) |
| AI-S07 | Membership opened from the paused AI coach screen: back works every time and reads "Back" | explore | pass (4185c1b, 2026-12-11 UX round: three round trips, back reads "Back"; BUG-0101 and BUG-0102 fixed) |
| AI-S08 | Another member's path (chats, usage) is 403 MEMBER_ACCESS_DENIED | explore | pass (f0eaf9e, 2026-12-23 RC) |

## Usage limits

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-L01 | The remaining count shows on the list and the chat and goes down after a message | flow 01, explore | pass (f0eaf9e, 2026-12-23 RC) |
| AI-L02 | 10 or fewer left: the line turns to the warning colour | explore | pass (f0eaf9e, 2026-12-23 RC: "1 message left this month" in the warning colour) |
| AI-L03 | At the limit: the composer pauses with the reset date, suggestions are disabled, no request is made | explore | pass (f0eaf9e, 2026-12-23 RC: "…They reset on Jan 1.", suggestion tap sends nothing, API 429 with resetsAt) |
| AI-L04 | Limit reached after the screen opened: the send fails, the composer pauses, no Retry | explore | pass (f0eaf9e, 2026-12-23 RC) |
| AI-L05 | Three parallel sends with one message left: exactly one is answered | explore | pass (1 request) |
| AI-L06 | Gym's members' AI pool used up: coach, workout plan and meal plan refuse without a request | explore | pass (API carries details.resetsAt; app copy not re-checked, the pool is shared) |
| AI-L07 | Burst limit (10 a minute): plain message with Retry | explore | pass (2026-12-11; not re-tested 2026-12-23 RC: needs the Redis password) |

## Errors

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-E01 | Provider failure or 30 s timeout: the message stays with a Retry and plain text | explore | not tested (f0eaf9e, 2026-12-23 RC: can't force a provider failure without changing the shared API's config) |
| AI-E02 | API offline or slow | explore | not tested (f0eaf9e, 2026-12-23 RC: shared API) |

## Workout and meal plans

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-P01 | Workout plan wizard (focus, goal, days, length) generates a plan with the chosen days and length | explore | pass (1 request: 3 days, 30 min → Mon/Wed/Fri, 32 min) |
| AI-P02 | Workout plan cards read correctly | explore | pass (4185c1b, 2026-12-11 UX round: "1 set", BUG-0105 fixed) |
| AI-P03 | Meal plan "Just this meal" with calories and protein generates a meal near the targets | explore | pass (1 request: 600 kcal / 40 g → 617 kcal / 42 g) |
| AI-P04 | Meal plan inputs out of range: checked in the form, input kept, Generate disabled | explore | pass (BUG-0077 fixed) |
| AI-P07 | Meal plan form: one tap on Generate plan or Back with the number pad open | explore | fail (4185c1b, 2026-12-11 UX round: still two taps for Back and for Generate plan, BUG-0103) |
| AI-P05 | A failed generate keeps the previous plan and shows a toast | explore | pass |
| AI-P06 | Add a suggestion to a routine, or a meal idea to today | explore | not tested (the app has no such action; the spec doesn't define one) |

## Can't test on the simulator

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-X01 | Voice input | phone | not tested (simulator) |
| AI-X02 | Camera for form tips and meal photos | phone | not tested (simulator) |
| AI-X03 | Response time and scrolling on a real device | phone | not tested (simulator) |

## UX round 1 (2026-12-11)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AI-U01 | The AI coach screen has a plain header with a Back button that leaves it (UX-003), including the paused screen | explore | pass (4185c1b, 2026-12-11 UX round) |
| AI-U02 | Workout tab: "Start <day>'s workout" is the only primary button; Regenerate plan is secondary (UX-016) | explore | pass (4185c1b, 2026-12-11 UX round) |
| AI-U03 | Meal plan tab: "Log meals in Nutrition" opens Nutrition and Back returns (UX-015) | explore | pass (4185c1b, 2026-12-11 UX round) |
| AI-U04 | AI coach Workout and Meal plan tabs in light mode and at XXL text (after a relaunch) | explore | pass, except a long meal plan title runs past its card at XXL (BUG-0116) |

