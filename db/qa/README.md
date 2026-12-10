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

## Other helpers

- `chat-reset.ts` makes sure the "QA Open" and "QA Approval" channels exist and clears the fixture member's blocks,
  reports, join requests, community rules acceptance and earlier "QA " messages, for the `chat-community` flows.
  It writes the database directly; the API doesn't need to run.
- `throwaway-member.ts '<command>'` creates a new DEVGYM member with a random password, runs the command with
  `QA_NEW_EMAIL` and `QA_NEW_PASSWORD` set, then removes the member (or deactivates its login if it left rows that
  can't be removed). Used by the `auth-onboarding` flows 06 and 07.
- `with-fixture-env.sh` also sets `QA_STAFF_EMAIL` and `QA_STAFF_PASSWORD` for the fixture staff login.
