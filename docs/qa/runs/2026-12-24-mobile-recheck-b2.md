# Mobile fixes re-check 2 — 2026-12-24 (simulator B)

## Run 1: re-check of BUG-0211, BUG-0212 and the auto-fit removal, and regression after the sign-in subflow change

- **Build:** `fix/mobile-rc-round@bef74f44` (not merged). Metro on 9005 from the `mobile-fixes` worktree; the API on
  9001 runs develop; the `db/qa` wrappers ran from the develop checkout.
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4 (UDID 001BA59B…), dark appearance
- **Who:** `qa-nutrition-calendar` agent, 2026-12-24 from 06:45 local time (Asia/Manila)

### Setup

- No scenario was seeded: another agent used the fixture member on simulator C at the same time, and every scenario
  wipes workouts. Today's meal log was empty.
- Credentials came from `db/qa/with-fixture-env.sh` and throwaway members from `db/qa/throwaway-member.ts`, and reached
  Maestro only as `-e` values. Maestro's console output went through a filter that masks the passwords and every
  `Input text` line. Every Maestro command passed `--udid` and ran under a perl alarm time limit.
- Maestro output and ad-hoc flows were kept in the session scratch directory, outside the repo.
- AX5 is `content_size accessibility-extra-extra-extra-large`, and every AX5 check started from a relaunch.

### Fix re-tests (AX5)

| Check | Result |
|-------|--------|
| BUG-0211, Change targets: "Balanced" whole on one line with Recommended under it; stats readable | pass, twice (Daily 2,580 / 2,310 / 2,030 kcal; Close saves nothing) |
| BUG-0211, onboarding pace step (throwaway member, removed afterwards) | pass, twice (Daily 2,550 / 2,270 / 2,000 kcal) |
| BUG-0211, Change targets at the default size: name and badge side by side, three stats across | pass |
| BUG-0212, Chat tab: "Announcements" full size on one line, "News from your gym" under it | pass, twice (icons and chevrons are hidden at AX5) |
| BUG-0212, Chat tab: channel names in full; tapping Announcements, General and Browse channels opens each | pass |
| BUG-0212, Chat tab at the default size: icons and chevrons | pass |
| Chat tab: General's unread count badge readable | fail (BUG-0236, twice: the 22 pt badge clips its number) |

### Auto-fit removal (AX5)

| Check | Result |
|-------|--------|
| Me: Membership card title | pass, twice (whole, full size) |
| Leaderboard: title, Rankings and My PRs tabs | pass, twice |
| Staff tab headers: Dashboard, Check-ins, Members, Announcements, More | pass, twice |
| Active workout set table (Barbell Bench Press, opened and discarded, not saved): Set/Last/kg/Reps, set numbers, Add set, Add exercises | pass, twice |
| Member tab bar: Home, Train, Check in, Chat, Me | pass |
| Staff tab bar | fail (BUG-0234, twice: "Check-i…" and "Announ…") |
| Staff Dashboard tiles (seen while checking the headers) | fail (BUG-0235, twice: "Total member / s"; "7 days" covers the clock icon) |

### Regression (default size)

| Flow | Result |
|------|--------|
| nutrition-calendar/01-quick-add | pass |
| chat-community/01, 02, 04, 05, 06 | pass |
| chat-community/03-report-and-block | pass on a re-run (first run: the runner didn't pass the trainer sign-in; second: the sign-in rate limit) |
| checkin-home/01–04 | pass, 4 of 4 (run one at a time, after the folder run hit the sign-in rate limit) |
| ai-coach/01-open-coach, 02-chat-message | pass, 2 of 2 (1 AI request) |
| auth-onboarding/01–07 through `db/qa/throwaway-member.ts` | pass, 7 of 7 (throwaway member removed) |
| Home, Me, Nutrition (and Change targets) and Chat spot-check | pass (same layout as before) |
| Staff Dashboard, Check-ins and Announcements spot-check | pass |

### Sign-in subflow at AX5

| Check | Result |
|-------|--------|
| checkin-home/01 at AX5: the shared sign-in subflow signs in and reaches Home | pass, twice |
| checkin-home/01 at AX5, the rest of the flow | fail (flow only): "AI coach" is below the fold and the flow asserts without scrolling. An ad-hoc copy that scrolls passes |
| auth-onboarding/01-sign-in at AX5 | fail (flow only): flow 01 doesn't use the subflow; it taps "Welcome back", which is scrolled off screen |

### Bugs

| Id | Severity | Result |
|----|----------|--------|
| BUG-0211 | medium | fixed (`fixedIn: fix/mobile-rc-round@bef74f44`, with a note and screenshots) |
| BUG-0212 | low | fixed (`fixedIn: fix/mobile-rc-round@bef74f44`, with a note and screenshot) |
| BUG-0234 | low | new: staff tab bar at AX5 cuts "Check-ins" and "Announce" |
| BUG-0235 | low | new: staff Dashboard at AX5, "member / s" and the "7 days" pill over the icon |
| BUG-0236 | low | new: Chat tab at AX5, the unread count badge clips its number |

### Notes

- **Sign-in rate limit:** the per-IP sign-in limit (10 a minute) was hit several times, because both simulators sign in
  the fixture accounts often. Flows run one at a time with gaps of about a minute passed.
- **Flow fixes to consider (not app bugs):** `auth-onboarding/01-sign-in` could use the keyboard's keys like the shared
  subflow. `checkin-home/01` could scroll to "Today" and "AI coach" (with a low visibility percentage, since the Today
  card is taller than the screen at AX5). `subflows/dismiss-system-prompts.yaml` doesn't reach "Don't Allow" on the
  Health sheet at AX5 and needs a scroll first.
- **AX5, after the sign-in form scrolls for the keyboard:** with the keyboard hidden, the form stays scrolled, so the
  title is off screen and the lower half is empty. Scrolling back works. Not filed.
- Ad-hoc flows: AX5 Change targets, Chat rows, Me/Leaderboard/active workout, staff tab walk, onboarding pace (throwaway).
- AI requests: 1 (ai-coach flow 02). No meal estimate or meal idea was requested.
- Data from other sessions was visible during the run (General's member count changing, "QA MR" messages); it isn't
  from this run.
- Clean-up: the text size is back to `large`. No meals logged today. Both test workouts were discarded. The coach
  chat was deleted by flow 02. The chat flows cleaned up their own rows. All throwaway members were removed by the
  wrapper. The app is signed in as the fixture member.
- Can't test on the simulator: HealthKit (the prompt was declined), real-device performance, the camera, haptics,
  VoiceOver gestures.
- No secret was printed. Passwords went only through `db/qa/with-fixture-env.sh`, the throwaway wrapper and `-e`;
  `.env` files, the seed and Maestro's `commands.json` and `maestro.log` weren't read.
