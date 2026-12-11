# QA records

What we test in the member app, the web portal and the admin console, how, and the result of each run.

- **`<area>.md`** is the test catalogue for an area. Each check has an id, how it's tested (a Maestro flow, a
  Playwright spec, exploratory testing by a QA agent, or by hand on a phone), and its latest result with the date
  and build.
- **`runs/YYYY-MM-DD-<area>.md`** is the log of one test session: the build, the environment, every check that
  ran and whether it passed, failed or couldn't be tested, plus the bugs found.

Every test session writes a run log and updates the catalogue, including re-tests after fixes. Bugs are recorded
on the team's private bug board as `BUG-NNNN`, and these files refer to them by id only. Never put credentials or
the bug board link in these files, because the repository is public.

Result values: **pass**, **fail** (with the bug id), **blocked** (another bug stopped it), and **not tested** (with
the reason, for example a simulator limit).

How the tests run: [`docs/03-engineering/e2e-testing.md`](../03-engineering/e2e-testing.md).

| Area | Catalogue | QA agent |
|------|-----------|----------|
| Workouts | [workouts.md](./workouts.md) | `qa-workouts` |
| Overload, deload weeks and badges | [overload-badges.md](./overload-badges.md) | `qa-overload-badges` |
| Nutrition and progress calendar | [nutrition-calendar.md](./nutrition-calendar.md) | `qa-nutrition-calendar` |
| Web portal and admin console (smoke) | [web-admin.md](./web-admin.md) | none (Playwright, runs in CI) |
| Sign-in, account access and onboarding | [auth-onboarding.md](./auth-onboarding.md) | `qa-auth-onboarding` |
| Community chat, channels and announcements | [chat-community.md](./chat-community.md) | `qa-chat-community` |
| Check-in, presence and Home | [checkin-home.md](./checkin-home.md) | `qa-checkin-home` |
| AI coach (coach chat, workout and meal plans, limits) | [ai-coach.md](./ai-coach.md) | `qa-ai-coach` |
| Staff screens in the mobile app (owner, staff, trainer) | [staff-mobile.md](./staff-mobile.md) | `qa-staff-mobile` |
