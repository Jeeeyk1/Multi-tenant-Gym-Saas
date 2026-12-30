# End-to-end testing

- **Member app:** Maestro flows on the iOS Simulator, run by QA agents (below). Android: set up with
  [`android-setup.md`](android-setup.md); the plan for bringing the flows to Android is in
  [`docs/implementation/android-plan.md`](../implementation/android-plan.md).
- **Web staff portal and admin console:** Playwright smoke tests, run in CI
  ([Web and admin smoke tests](#web-and-admin-smoke-tests-playwright)).

## Mobile (Maestro)

The member app is tested end to end with [Maestro](https://maestro.mobile.dev). It drives the app on the iOS
Simulator the way a member would: tapping, typing and checking what's on screen. QA agents run the flows and record
the bugs they find.

## Layout

```
apps/mobile/.maestro/
  subflows/            # shared steps (sign-in, open Train, delete QA routines)
  workouts/            # one folder per area
    config.yaml        # flow order for the area; stops at the first failure
```

- Flows match on visible text and accessibility labels, not testIDs. A good accessibility label is also a stable test
  selector. If a flow can't find something, fix the label in the app first.
  - A control nested inside an element that is grouped for screen readers (for example, the Start button on a
    routine card) isn't visible to Maestro. Reach it another way, as the flows do, or add a `testID` if there's no
    other way. Don't break the grouping.
- Flows within an area may depend on earlier ones. For example, `workouts/02` starts the routine that `01` saves.
  List the order in the area's `config.yaml` (`executionOrder.flowsOrder`, with `continueOnFailure: false`). Flow
  `name`s match their file names.
- Flows clean up the data they create (the QA routine), so the shared fixture member never hits limits. Sessions
  stay in history.
- Credentials are passed with `-e` at run time and never written into flows. The repository is public.

## Running

Prerequisites:
- Maestro installed (`curl -fsSL "https://get.maestro.mobile.dev" | bash`; needs Java 17+).
- A booted simulator with a debug build of the app (`pnpm --filter @gym-saas/mobile exec expo run:ios --port 9005`).
- The local API and database running with the dev fixtures seeded.

```bash
cd apps/mobile
../../db/qa/with-fixture-env.sh 'maestro test .maestro/workouts \
  -e EMAIL="$QA_EMAIL" -e PASSWORD="$QA_PASSWORD" -e GYM_CODE=DEVGYM \
  --test-output-dir ../../.qa-output/workouts'
```

`db/qa/with-fixture-env.sh` reads the fixture member's sign-in from the seed file and runs the quoted command with
`QA_EMAIL` and `QA_PASSWORD` set, so the password never has to be typed or shown.

Screenshots and logs go to `.qa-output/`, which is gitignored.

## Test records

Every test session is documented in [`docs/qa/`](../qa/README.md):
- each area has a catalogue of checks with their latest result;
- each session has a run log of what was tested and whether it passed.

QA agents write both as part of their run.

## QA agents

Each area has an agent in `.claude/agents/qa-<area>.md`. It runs that area's flows, explores edge cases, and records
bugs on the team's private bug board (a claude.ai artifact). The board's link is given to the agent in its prompt
and is not stored in the repository.

| Agent | Area | Status |
|-------|------|--------|
| `qa-workouts` | My workouts, builder, active workout, rest timer, history | flows written |
| `qa-overload-badges` | Overload celebration, badges, deload weeks | flows written |
| `qa-nutrition-calendar` | Meal logging, progress calendar | flows written |
| `qa-auth-onboarding` | Gym code, sign-in, activation, sessions, onboarding, account deletion | flows written |
| `qa-chat-community` | Chat, channels, reporting and blocking, announcements | flows written |
| `qa-checkin-home` | Check-in, presence, Home, membership states | flows written |
| `qa-ai-coach` | AI coach chat, suggestions, meal ideas, usage limits (8 AI requests per run) | flows written |
| `qa-staff-mobile` | Staff screens in the mobile app, per role (owner, staff, trainer) | flows written |
| `qa-web-portal` | Staff web portal and admin console, per role, with Playwright (exploration on top of the CI smoke suite) | agent written |

`apps/mobile/.maestro/expired/` checks the read-only note on each member write screen for an expired member. It has no agent of
its own; run it with the membership set up as its `config.yaml` describes.

`ux-review` is not a QA agent: it walks the app on its own simulator and writes a design review to `docs/ux/reviews/`.
Give QA and UX runs different simulators and pass `--udid` to every Maestro command.

`db/qa/with-fixture-env.sh` sets every fixture account's sign-in: `QA_EMAIL` / `QA_PASSWORD` (member),
`QA_STAFF_*`, `QA_TRAINER_*` and `QA_OWNER_*`.
Flows that change or delete an account (onboarding, delete account) use a throwaway member instead:
`db/qa/throwaway-member.ts [--timeout <seconds>] <maestro arguments>` creates one with a random password, runs Maestro
from `apps/mobile` with it added as `ONB_EMAIL` / `ONB_PASSWORD` (no shell) and removes it afterwards (see
`db/qa/README.md`).

The admin console needs a system admin with an authenticator. `db/qa/admin-qa.ts` keeps one for local QA,
`qa-admin@example.test`, with the authenticator already on:

```bash
pnpm exec tsx db/qa/admin-qa.ts create   # creates the QA admin, or resets it with a new password and secret
pnpm exec tsx db/qa/admin-qa.ts delete   # removes it and its backup codes, and deletes the local file
```

- **Local only:** it refuses any database that is not on this machine, with the same check as the other `db/qa`
  scripts (`db/qa/local-db.ts`).
- **Where the sign-in goes:** `create` writes `QA_ADMIN_EMAIL`, `QA_ADMIN_PASSWORD` and `QA_ADMIN_TOTP_SECRET` to
  `db/qa/.admin-qa.env` (gitignored, mode 600). It prints only "created" or "reset" and the email.
- **Keys:** `DATABASE_URL` and `MFA_ENCRYPTION_KEY` come from the root `.env`, so run it from the checkout whose
  `.env` the local API uses. With another key, the API can't read the secret and every code is refused.
- **Using it:** `with-fixture-env.sh` exports the three variables when the file exists. A Playwright script gets a
  code from `currentTotp(process.env.QA_ADMIN_TOTP_SECRET)` in `db/qa/totp.ts`:

  ```bash
  db/qa/with-fixture-env.sh 'pnpm exec tsx .qa-output/admin/sign-in.ts'
  ```

- **One code per step:** the API accepts each 30-second code once. A second sign-in within the same step needs
  `currentTotp(secret, Date.now() + 30_000)`.
- **Never print** the variables, the file or a code, and don't record a Playwright trace of the sign-in (traces
  include typed values).

New area agents copy `qa-checkin-home.md` (the newest template) and change the area, the spec, the exploration list
and the severity rules.

## Simulator gotchas

- A debug build keeps Metro's address in app storage, and `clearState` wipes it. Every `launchApp` passes
  `RCT_jsLocation: localhost:9005`.
- Maestro matches text without regard to case, and it also matches what's typed in text fields. Match result rows by
  their full label (for example `"Barbell Squat, .*"`), not by a bare name that's also in the search box.
- `hideKeyboard` is unreliable on iOS. Tap plain text instead. `back` is Android-only.
- On a fresh install, iOS asks to save the password and for Health access, and a run can earn a badge. The
  subflows in `subflows/dismiss-*.yaml` handle these.
- After a native dependency changes (for example expo-video), rebuild the app with
  `npx expo run:ios --no-bundler --device <udid>`. An old build fails with "Cannot find native module".
- To read JS console output without DevTools, connect to Metro's inspector (`/json/list` on port 9005) and listen
  for `Runtime.consoleAPICalled`.

## What the simulator can't test

Haptics, lock-screen notifications (the rest timer alert), HealthKit, the camera, real-device performance, and media
on r2.dev (blocked on some office networks). Check these by hand on a phone before a release.

## Web and admin smoke tests (Playwright)

`e2e/` (package `@gym-saas/e2e`) drives the built web portal and admin console in Chromium against the real API,
on a throwaway database with the dev fixtures. It is a smoke suite: one pass through each main flow, not every
edge case. CI runs it in the job "E2E smoke (web + admin)".

| Spec | Flow |
|------|------|
| `web/auth.setup.ts` | Owner signs in (gym code, email, password); the session is reused by the owner specs |
| `web/members.spec.ts` | Register a member with a plan, check them in, renew the membership |
| `web/staff.spec.ts` | Invite a staff member (shows as Invite pending) |
| `web/chat-moderation.spec.ts` | Dismiss one reported message, remove another |
| `web/billing.spec.ts` | Billing page loads and lists the open invoice |
| `web/staff-access.spec.ts` | Staff sign in; Billing, Staff and Settings are hidden and their URLs redirect |
| `admin/admin.spec.ts` | First sign-in turns on the authenticator, then sign-in with a code, gym list, verify a payment |

### Running locally

Prerequisites: the local Postgres and Redis running (`pnpm db:up`), shared packages built and the Prisma client
generated. Chromium once: `pnpm --filter @gym-saas/e2e exec playwright install chromium`.

```bash
pnpm --filter @gym-saas/e2e test:full   # fresh database, build api/web/admin, run the suite
pnpm --filter @gym-saas/e2e test        # rerun on the same database and builds
pnpm --filter @gym-saas/e2e report      # open the last HTML report
```

- **Database and Redis:** `gym_saas_e2e` on the server in the root `.env` `DATABASE_URL`, and Redis db 14 on the
  root `.env` `REDIS_URL`. CI sets `E2E_DATABASE_URL` and `E2E_REDIS_URL`. The suite refuses a database name not
  ending in `_e2e` and any other Redis db, so it can't drop or flush someone else's data. `db:prepare` drops and
  recreates the database, applies migrations and all seeds (dev fixtures included) and checks drift; global setup
  empties the Redis db at the start of each run.
- **Servers:** Playwright starts the API on 9041, web on 9042 and admin on 9043 (`E2E_API_PORT`, `E2E_WEB_PORT`,
  `E2E_ADMIN_PORT`), and reuses ones already running locally. The web bundle compiles the API URL in, so
  rebuild (`build:apps`) after changing a port or the web code.
- **The API runs with `NODE_ENV=test`**, so it ignores `.env` files and never sees real provider keys. Its JWT and
  MFA secrets are random per run (`e2e/support/servers.ts`). Emails fail to send, which no flow depends on.
- **Sign-ins:** owner and staff use the dev fixture accounts; the password is read from the seed file's header
  (`fixtureLogin` in `e2e/support/env.ts`), never written into a spec. Global setup creates a new system admin per
  run with a random password, kept only in the gitignored `e2e/.state/`.
- **Admin MFA:** the first admin test turns the authenticator on the way a person who can't scan the QR code would:
  it reads the key shown on the page and computes codes with `otpauth` (same settings as the API's `TotpAdapter`).
  The next sign-in uses the code of the next 30-second step, because a code is accepted only once.
- **Fixtures** (`e2e/global-setup.ts`), tagged per run so reruns don't collide: two reported chat messages, an open
  invoice, an invoice awaiting verification and a membership plan. The seeded plan isn't used because its fixed id
  fails the API's UUID check.

### Writing tests

- Select by role and label first (`getByRole`, `getByLabel`). If an element has no accessible name, add one in the
  component (a real `<label htmlFor>`, an `aria-label`); use a `data-testid` only for something with no role, such
  as the MFA setup key.
- Owner specs run with the saved owner session. A spec for another person sets
  `test.use({ storageState: { cookies: [], origins: [] } })` and signs in itself.
- Create people with `uniquePerson()` so reruns on the same database never collide.
- Keep sign-ins few: the API allows 10 per minute per address on each sign-in route.
- Failure screenshots, traces and the HTML report go to `e2e/test-results/` and `e2e/playwright-report/`
  (gitignored; CI uploads them when the job fails). Traces include typed values, which here are only fixture and
  per-run passwords.

