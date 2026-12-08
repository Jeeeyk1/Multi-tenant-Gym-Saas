# QA scenarios

`scenarios.ts` puts the dev fixture member's history into a known state, so the streak badges, deload weeks and
progressive overload can be tested in the app without weeks of real use. It only runs against a local database.

```bash
pnpm exec tsx db/qa/scenarios.ts --list
QA_PASSWORD=<fixture password> pnpm exec tsx db/qa/scenarios.ts overload-silver-ready
```

The fixture password is in `db/seeds/005_dev_fixtures.sql`. Pass it as an environment variable and never write it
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
