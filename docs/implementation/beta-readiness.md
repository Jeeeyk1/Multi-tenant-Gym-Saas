# Beta readiness

The bar the product must clear before the first beta testers get a TestFlight or Play build. Agreed on 2026-12-22.
Beta starts when every item below is met. The target moved from 1 January to mid-January to make room for it.

## The bar

1. **Bugs.** No open critical or high bugs on the QA bug board. Every medium bug is fixed or explicitly deferred
   with the owner's agreement (recorded in the bug's notes).
2. **QA coverage.** Every area has a clean `qa-<area>` run on the release-candidate build: no new critical or high
   bugs. The areas:
   - mobile: workouts, overload and badges, nutrition and calendar, auth and onboarding, chat and community,
     check-in and home, AI coach, staff mobile;
   - web portal (`qa-web-portal`);
   - admin console (`qa-web-portal`, area `admin-console`).
3. **Automated tests green on the final commit.** API unit and integration tests, the web and admin e2e smoke suite,
   and the Maestro flows.
4. **Real devices.** The real-device checklist (E6, `docs/qa/real-device-checklist.md`) passes on an iPhone, and the
   Android checks in `docs/implementation/android-plan.md` pass on an Android phone.
5. **Load and security.** The load test (E7, `docs/03-engineering/load-testing.md`) meets its targets, and a full
   code security scan has no open findings. That includes the open CodeQL alerts on `develop`.
6. **Freeze.** The last week before beta takes fixes only, no features. Every fix is re-tested by the QA agent for
   its area.

A run is "clean" when it files no critical or high bug. Lower-severity findings from that run still go through
item 1.

## Status

Updated as items move. Run logs are in `docs/qa/runs/`.

| Item | Status (2026-12-22, end of day) |
|------|---------------------|
| 1. Bugs | None open. BUG-0098 to BUG-0179 are fixed and re-tested. |
| 2. QA coverage | Web portal: runs 1–4 on 2026-12-22, the last only re-tests. Admin console: first runs on 2026-12-22 (runs 1–3); all 16 bugs from run 1 fixed and re-tested. Staff mobile: keyboard re-test and flows 4/4 on 2026-12-22. Other mobile areas: last runs 2026-12-11, so they need a run on the release candidate. |
| 3. Automated tests | On the integration branch: API unit and integration tests and the e2e smoke suite pass. The other Maestro flows still need to run on the release candidate. |
| 4. Real devices | Not started. Waiting on the Apple and Google developer accounts and the first builds. |
| 5. Load and security | E7 not run. Full scan not run. A security review ran on every PR in this round, and its low findings were fixed. CodeQL alerts are still open on `develop`. |
| 6. Freeze | Not started. |

## Before the bar

Still to build or fix before the release candidate:
- ~~the web portal product decisions~~ (done 2026-12-22: Renewals Due/History, ⌘K members, member hub, phone front desk);
- ~~the remaining web UX findings~~ (done 2026-12-22);
- ~~a local admin QA account and the first admin console QA run~~ (done 2026-12-22);
- the CodeQL backlog and the full security scan;
- a QA run of every mobile area on the release candidate;
- the brand name, which sets the bundle ID, domain and store listing. It must be final before the first upload.
