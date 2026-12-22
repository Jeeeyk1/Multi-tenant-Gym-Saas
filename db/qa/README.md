# QA scenarios

`scenarios.ts` puts the dev fixture member's history into a known state, so the streak badges, deload weeks and
progressive overload can be tested in the app without weeks of real use. It only runs against a local database.

```bash
pnpm exec tsx db/qa/scenarios.ts --list
db/qa/with-fixture-env.sh 'pnpm exec tsx db/qa/scenarios.ts overload-silver-ready'
```

`with-fixture-env.sh` sets `QA_PASSWORD` from the seed file without printing it; never write the password
anywhere. The API must be running, because workout history is saved through it so the real overload rule scores
each session.

## What a scenario does

1. **Checks** first that the database and the API are local, that the password works and that the exercise library
   is seeded, so a failed run never leaves the member half-wiped.
2. **Wipes** the fixture member's:
   - workout sessions, with their sets and overload results;
   - deload weeks;
   - overload and nutrition badges;
   - meals and fitness plans that an earlier scenario added.
   Other badges and real meals are kept.
3. **Seeds** its history:
   - **Workouts:** a bench press and squat session on the Wednesday of each seeded week, saved through the API
     oldest first, so each one compares with the week before.
   - **Deload weeks:** inserted directly, before the workouts, because the app only allows this week and last week.
   - **Meals:** one meal at the target calories and protein each Monday to Friday before today, inserted directly in
     one transaction, because the app only allows backdating 30 days. To give those days targets, a copy of the
     member's latest plan is dated 9 months back (`calculator_version = 0`).
4. **Prints what to expect** in the app. Badges are awarded by the API when a session is saved or a meal is logged,
   so seeding workouts can already award the lower tiers (for example Level Up while seeding
   `overload-silver-ready`).

Sign out and back in, or relaunch the app, after seeding so it refetches.

## Scenarios

Run `--list` for the current list and what each expects. Each `overload-badges` Maestro flow names the scenario it
needs in its top comment.

## Throwaway members

`throwaway-member.ts` creates a brand-new DEVGYM member (`qa+throwaway-<random>@example.com`, "QA Throwaway", no
profile, so the app starts onboarding), runs Maestro from `apps/mobile` with its sign-in added as
`-e ONB_EMAIL=... -e ONB_PASSWORD=...` (and in `QA_NEW_EMAIL` / `QA_NEW_PASSWORD`), and removes it afterwards. Its
arguments go to `maestro` as they are, with no shell. `--timeout <seconds>`, given first, stops Maestro after that long
and still removes the member. The password is random and never printed. If the app already deleted the account, or the
member left rows that can't be removed, its login is deactivated instead. It only runs against a local database.

```bash
db/qa/with-fixture-env.sh 'pnpm exec tsx db/qa/throwaway-member.ts --timeout 600 test .maestro/auth-onboarding \
  -e EMAIL="$QA_EMAIL" -e PASSWORD="$QA_PASSWORD" -e GYM_CODE=DEVGYM'
```

Use it for anything that changes or deletes the account (onboarding, delete account), never the fixture member.

## QA admin

`admin-qa.ts` keeps a local system admin for testing the admin console, `qa-admin@example.test`, with the
authenticator already on. `create` makes it, or resets it with a new random password and TOTP secret; `delete`
removes it and its backup codes and deletes the local file. It only runs against a local database.

```bash
pnpm exec tsx db/qa/admin-qa.ts create
db/qa/with-fixture-env.sh 'pnpm exec tsx .qa-output/admin/sign-in.ts'
pnpm exec tsx db/qa/admin-qa.ts delete
```

The sign-in is written to `.admin-qa.env` (gitignored, mode 600) and reaches commands only through
`with-fixture-env.sh`, as `QA_ADMIN_EMAIL`, `QA_ADMIN_PASSWORD` and `QA_ADMIN_TOTP_SECRET`. `totp.ts` exports
`currentTotp(secret)` for the code. `MFA_ENCRYPTION_KEY` must match the local API's, so run `create` from the checkout
whose `.env` the API uses. Never print the values or a code.
