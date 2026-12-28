# AI Usage & Allowances

AI is FitOps's cost, paid out of each gym's subscription, so every AI call is costed and capped.

## Two pools per gym, by plan
Each billing plan (`plans`) carries two monthly caps per gym, in US micro-dollars (migration 0053). A system admin
edits them in the admin console (Plans → AI allowances, `PATCH /admin/billing-plans/:id`); each change is logged with
the plan, the new values and the admin. Defaults:

| Plan (tier) | Staff AI assistant | Members' AI (workouts, meals) |
|---|---|---|
| Starter (`BASIC`) | $1.50 | $2.00 |
| Standard (`STANDARD`, legacy `GROWTH`) | $2.50 | $3.50 |
| Pro (`PRO`, legacy `ENTERPRISE`) | $5.00 | $7.00 |

- The month is the **calendar month in the gym's timezone**, the same as members' own limits. It stays monthly on
  yearly billing.
- No `ACTIVE`/`TRIALING` subscription means no AI, so checks fail closed. A `PAST_DUE` gym is in its grace period for
  the rest of the app, but has no AI until it pays.
- A cap of 0 turns that pool off.
- Members also keep their own per-feature monthly limits (`modules/ai/domain/member-ai-limits.ts`).

## Cost of each call
- `ai_usage_log` records `model`, `input_tokens`, `output_tokens` and `cost_usd_micros` for every call.
- Prices are in `apps/api/src/common/adapters/ai/ai-pricing.ts`. Check them against the provider price lists when
  models change. An unknown model is charged at the highest known price.
- Staff assistant questions are recorded even when a step fails, since the model calls that ran still cost money.
- If saving a usage row fails, the answer is still returned and the full usage is logged at `error`
  (`assistant usage not recorded …` / `member AI usage not recorded …`), so the row can be rebuilt.
- Every call is logged (`assistant usage …` / `member AI usage …`) with gym, model, tokens and cost.
- An unknown model logs `no price for model …` at `warn`.

## Staff AI assistant
- **Who:** Owner and Staff (`insights.query`). Revenue questions (renewal amounts, revenue trends) need
  `reports.view`, which is Owner only, and are refused inside the tool whatever the model asks. Counting renewals
  is fine for Staff.
- **Daily limit per person** (gym timezone): Owner 40, Staff 15. On top of that there's the 15-per-minute burst
  limit.
- **Per question:** the last 6 turns of history, at most 4 model steps, 800 output tokens per step.
- **Dates are the gym's** (`gyms.timezone`, read once per question with the gym's AI plan), never the server's or
  the database's: `today` starts at the gym's midnight, `this_week` on the gym's Monday (weeks run Monday to Sunday,
  as `mondayOf` and Postgres `date_trunc('week')`), `this_month` on the gym's 1st. A `from`/`to` date covers the
  gym's whole day; `last_n_days` is a rolling window back from now. `get_trend` buckets by the gym's day, week and
  month (`AT TIME ZONE` with the zone as a bound parameter), and `get_member_checkin_status` checks the gym's day
  (today by default). A stored zone Intl can't read falls back to Asia/Manila with a warning.
- **The model is told the gym's date.** Each question's user turn starts with a server-built line: the gym's local
  time, weekday, date and zone, and yesterday's date (`gymClockNote`, e.g. "It is 00:10 on Thursday 2026-12-24 in
  the gym's time zone (Asia/Manila). Yesterday was Wednesday 2026-12-23."). It is not in the system prompt: the tools
  and system prompt stay byte-identical across questions, so they remain a cacheable prefix (prompt caching isn't
  turned on today; the default `claude-haiku-4-5` only caches prefixes of 4096+ tokens, and it doesn't support
  mid-conversation system messages, so the line goes in the user turn). History turns are sent without it.
- **Relative ranges:** presets `yesterday`, `last_week` (the previous Monday-to-Sunday week) and `last_month` (the
  previous calendar month) cover whole gym periods, next to `today`, `this_week` and `this_month`. Any other day or
  span ("last Monday", "3 to 10 Dec") is `from`/`to` dates, which the model works out from the gym's date. An unknown
  preset is refused (before, it quietly meant all time).
- **Quoted dates:** `query_metric` results include `period: { from, to, timeZone }`, the first and last gym day the
  numbers cover (`from` is null for all time). The model is told to quote those dates rather than work out a week or
  month itself.
- **Times in tool results are the gym's wall clock**, never UTC: `{ "date": "YYYY-MM-DD", "time": "HH:MM" (24-hour),
  "timeZone": "Asia/Manila" }` (`GymLocalTime` in `modules/ai-insights/domain/gym-local-time.ts`). Calendar-only
  values (trend periods, the day asked about) stay `YYYY-MM-DD`. Today only `get_member_checkin_status` returns
  times: `lastCheckInOnDate` (the latest check-in on the day asked about, or null) and, separately,
  `previousCheckIn` (the latest before that day, or null), so a member who came yesterday isn't reported as having no
  earlier check-in. Any new tool that returns a moment must use the same shape. The system prompt says times are
  already local and must not be converted or called UTC.
- **Range limits:** `last_n_days` is a whole number from 1 to 366. A trend covers at most 366 days by day, and
  1096 days (three years) by week or month; `from` must not be after `to`. Refusals go back to the model.
- **Actions** (register, renew, suspend, reactivate a member) are only proposed by the model. The API checks the
  input and the person's permission, stores the action in Redis for 10 minutes under the gym and person, and returns
  it as `pendingAction`. It runs only when that person presses confirm (`POST …/insights/actions/:id/confirm`); it can
  run once. The confirm makes no AI call. Proposing, confirming, cancelling and failures are logged with the action
  id. If Redis is down, actions are refused (not run without confirmation).
- **Errors (all 429 except the first):**
  - `FEATURE_NOT_AVAILABLE` (403): the plan doesn't include the assistant.
  - `AI_ALLOWANCE_EXCEEDED`: the gym's monthly assistant pool is used up; the message gives the reset date.
  - `AI_DAILY_LIMIT_REACHED`: this person's questions for today are used up.
  - `RATE_LIMITED`: the burst limit.

## Members' AI
- Checked in `MemberAiLimitsService.run()`, which every member AI feature goes through: first the membership
  (`403 MEMBERSHIP_NOT_ACTIVE` unless it is ACTIVE, core-flows §13), then the gym pool (`GYM_AI_ALLOWANCE_EXCEEDED`),
  then the member's own limit (`MEMBER_AI_LIMIT_REACHED`). Codes are `MemberAiErrorCode`.
- The two 429s carry `details.resetsAt` (ISO instant); the message has no date, the app writes it in its own words.
- The gym pool isn't locked, so at worst one call already in flight goes slightly over.
- The AI coach chat (`coach_chat`) is one of these features: 100 messages a month per member, plus a 10-a-minute
  burst limit (`docs/05-ai/coach-chat.md`).

## Not covered yet
- **Landing-page chat** (public, `modules/public`) is limited per IP only (10/min, 100/day), with no cost logging or
  global cap. Planned for 4E hardening.

## Code
`modules/ai-usage` (`AiAllowanceService`, `AiUsageRepository`) is shared by `modules/ai-insights` (assistant) and
`modules/ai` (members). Usage for the meter: `GET /gyms/:gymId/insights/usage`.

## In the apps
- **Web and mobile assistant:** a usage line above the input shows today's questions and the monthly pool. It
  warns at 80% of the pool or 3 questions left. At 100%, or with no questions left, the input pauses with the
  reset date (`resetsOn`, the day in the gym's timezone). On a plan without the assistant, `assistant` is null and
  the chat says so. A limit error (`AI_ALLOWANCE_EXCEEDED`, `AI_DAILY_LIMIT_REACHED`, `FEATURE_NOT_AVAILABLE`)
  pauses the input even if the meter couldn't load. A paused web tab rechecks when it becomes visible again.
- **Empty chat:** lists what the assistant can and can't do; revenue suggestions appear only with `reports.view`.
