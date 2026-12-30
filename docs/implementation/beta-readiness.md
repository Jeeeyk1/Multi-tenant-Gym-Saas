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

| Item | Status (2026-12-30) |
|------|---------------------|
| 1. Bugs | No critical or high open. Open mediums: BUG-0198 and BUG-0223 (expired members, branch `fix/expired-member-access` in review) and BUG-0238 (staff Members list at AX5). Low: BUG-0200, BUG-0239. |
| 2. QA coverage | Every area ran on the release candidate between 2026-12-22 and 2026-12-28: web portal, admin console, staff mobile, and all seven member areas, plus a full AX5 (largest text) sweep of the app. A last clean pass on develop is due once the open branches merge. |
| 3. Automated tests | Green on develop: API unit and integration tests, e2e smoke, and the Maestro flows, now also runnable at AX5 for sign-in, check-in and workouts. CodeQL: 0 open alerts. |
| 4. Real devices | Not started. Waiting on the Apple and Google developer accounts and the first builds. |
| 5. Load and security | E7 not run. A security review ran on every PR. Fixed: admin session revocation, removed-member and deactivated-staff sessions, membership dates in the gym's timezone, and every web server action taking the gym from the session. The full code scan ran 2026-12-28; its fixes merged in #134 (2026-12-30) after two QA runs. CodeQL: 0 open alerts. A few low-risk scan items stay open and are tracked privately. |
| 6. Freeze | Not started. |

## Before the bar

Still to build or fix before the release candidate:
- ~~the web portal product decisions~~ (done 2026-12-22: Renewals Due/History, ⌘K members, member hub, phone front desk);
- ~~the remaining web UX findings~~ (done 2026-12-22);
- ~~a local admin QA account and the first admin console QA run~~ (done 2026-12-22);
- ~~the CodeQL backlog~~ (done 2026-12-23); ~~the full security scan~~ (fixes merged 2026-12-30, #134); the E7 load test, once the test environment deploys;
- ~~a QA run of every mobile area on the release candidate~~ (done 2026-12-23 to 2026-12-28); a last clean pass after the open branches merge;
- ~~design call to confirm: text stops growing at 34 pt, and tab bar labels stay at 11 pt~~ (confirmed: keep both);
- the brand name, which sets the bundle ID, domain and store listing. It must be final before the first upload.
