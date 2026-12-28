# Session-end regression — 2026-12-28 (simulator C)

## Run 1: regression after the sign-in and session changes, at the default size

- **Build:** `fix/app-session-end@73fda938` (not merged). Metro on 9005 from the `session-end` worktree; the API on
  9001 runs develop; the `db/qa` wrappers and scenarios ran from the develop checkout.
- **Device:** iPhone 17 Pro simulator "FitOps QA C", iOS 26.4 (UDID 7BA1A9EC…), text size `large` (default)
- **Who:** `qa-workouts` agent, 2026-12-28 from about 20:30 local time

### What changed (under test)

- A refused refresh, or `SESSION_ENDED` from the API or the socket, signs out to the gym-code screen with a message.
- Logout never blocks sign-out.
- Sign-in clears the query cache.

### Setup

- Credentials came from `db/qa/with-fixture-env.sh` and reached Maestro only as `-e` values. Maestro's console output
  went through a filter that masks the fixture passwords and drops every `Input text` line. Every Maestro command
  passed `--udid` and ran under a perl alarm time limit. Maestro output went to the session scratchpad; ad-hoc flows
  were kept in `.qa-output/session/` (gitignored).
- Sign-ins were spaced about a minute apart between runs (shared limit of 10 a minute). No 429 was seen.
- Scenarios: `clean` before workouts and nutrition-calendar, `overload-silver-ready` before overload-badges, `clean`
  at the end.

### Flows (default size)

| Flow | Result |
|------|--------|
| workouts/01-create-routine | pass |
| workouts/02-log-sets-and-finish | pass |
| workouts/03-history | pass |
| workouts/04-empty-workout-discard | pass |
| workouts/05-keyboard-done-set | pass |
| nutrition-calendar/01-quick-add | pass |
| overload-badges/01-silver-streak | pass |
| checkin-home/01-home-and-qr | pass |
| checkin-home/02-self-check-in-and-out | pass |
| checkin-home/03-staff-check-in | pass |
| checkin-home/04-whos-here-visibility | pass |
| ai-coach/01-open-coach | pass |
| ai-coach/02-chat-message | blocked (environment, see Notes): the coach answered "Your gym's AI features are paused for now." |

### Session checks

| Check | Result |
|-------|--------|
| Relaunching while signed in reopens on Home, with no gym-code screen and no "session has ended" notice | pass, 2 of 2 relaunches |
| Sign out from Me goes to the gym-code screen with no "session has ended" notice (normal sign-out) | pass, 2 of 2 |
| Member → sign out → staff sign-in: Dashboard and More show Dev Staff only, with no member name, email or membership number | pass, 2 of 2 |
| Staff → sign out → member sign-in: Home, Me and Train show the member's own data (Dev Member, member email, this week's workout and overload streak), with nothing from the staff account | pass, 2 of 2 |

### Bugs

None filed.

### Notes

- **ai-coach/02 blocked.** The fixture organisation's subscription is `PAST_DUE`. Its period ended on 2026-12-27, so
  the API finds no active plan and refuses member AI with `GYM_AI_ALLOWANCE_EXCEEDED`, as designed. The app showed
  the right paused copy, with no reset day because there's no plan to give one. This is local data, not a regression
  in this branch. No AI request reached a provider. The subscription was left as it was, because it's shared local
  state. Renew the DEVGYM subscription locally before the next ai-coach run.
- Ad-hoc flows (`.qa-output/session/`): `relaunch.yaml` (sign in, then stop and relaunch twice), `switch.yaml` with
  `signin-keys.yaml` (member → staff → member through sign-out and the sign-in form, with no clearState), and
  `relaunch-check.yaml` (final state).
- The SESSION_ENDED and refused-refresh paths themselves weren't forced in this run. The scope was a regression of
  the other flows.
- **Clean-up:** scenario `clean` ran (5 sessions and 2 streak badges wiped). The coach "QA" chats were removed by the
  flow's own clean-up, and check-in flows end checked out. Text size is `large`, and the app is signed in as the
  fixture member on Home.
- No secret was printed. Passwords went only through `db/qa/with-fixture-env.sh` and `-e`, with the console output
  masked. No `.env` file, the seed, or Maestro's `commands.json`/`maestro.log` was read. One read-only database
  query (the DEVGYM subscription status) used `db/qa/local-db.ts`, which printed no connection details.
