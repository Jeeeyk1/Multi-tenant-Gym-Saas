# Mobile fixes re-check — 2026-12-24 (simulator B)

## Run 1: re-check of BUG-0211, BUG-0212 and BUG-0214, and regression after the shared `Text` change

- **Build:** `fix/mobile-rc-round@88c03d0e` (not merged). Metro on 9005 from the `mobile-fixes` worktree; the API on
  9001 runs develop.
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4 (UDID 001BA59B…), dark appearance
- **Who:** `qa-nutrition-calendar` agent, 2026-12-24 from 05:32 local time (Asia/Manila)

### Setup

- The simulator was at the default text size (`large`). The app was relaunched to load the bundle.
- No scenario was seeded: another agent used the fixture member on simulator C at the same time, and workout data had
  to be kept. Today's meal log was empty.
- Credentials came from `db/qa/with-fixture-env.sh` and throwaway members from `db/qa/throwaway-member.ts`. Every
  Maestro command passed `--udid` and ran under a perl alarm.

### Re-tests

| Check | Result |
|-------|--------|
| BUG-0214, sign in, default size: tap Email, type, then "next"; Password is focused and gets the typing | pass, 3 runs (`pressKey Enter` once, the keyboard's next key twice) |
| BUG-0214, sign in, AX5: with Email focused, Password and Show are above the keyboard | pass, 4 runs |
| BUG-0214, sign in, AX5: after "next", Password has the caret and stays on screen; typed text goes into it | pass, 4 runs (field at y 227–294 pt, unchanged over 10 s; Show reveals the text) |
| BUG-0214, activate (deep link, unknown token), AX5 and default size: "next" on New password moves to Confirm password | pass, twice at each size (Activate gives the token error, not "Passwords do not match") |
| BUG-0211, Change targets at AX5: Goal date, Per week and Daily readable on every card | pass, twice (stacked, one per line; "Daily 2,580 / 2,310 / 2,030 kcal") |
| BUG-0211, Change targets at AX5: "Balanced" whole with Recommended under it | fail (BUG-0211, twice: still "Ba / la / nc / ed" beside Recommended) |
| BUG-0211, Change targets at AX5: close with the X without saving | pass (Nutrition still shows 2,310) |
| BUG-0211, onboarding pace step at AX5 (throwaway member) | fail (BUG-0211, once: the same title break; stats readable, Daily 2,550 / 2,270 / 2,000 kcal) |
| BUG-0211, Change targets at the default size | pass (three stats across, Recommended beside Balanced, as before) |
| BUG-0212, Chat tab at AX5: "News from your gym" in full, channel counts wrap | pass, twice |
| BUG-0212, Chat tab at AX5: "Announcements" on one line, readable | fail (BUG-0212, twice: the title is shrunk to about 4 pt) |

### Regression at the default size (shared `Text` change)

| Check | Result |
|-------|--------|
| nutrition-calendar 01-quick-add | pass (scenario `clean` not run; today was empty) |
| ai-coach 01-open-coach, 02-chat-message | pass, 2 of 2 (1 AI request) |
| checkin-home 01–04 | pass, 4 of 4 |
| chat-community 01–06 | pass, 6 of 6 (04 passed in the folder run; no rate limit hit) |
| auth-onboarding 01–07 through `db/qa/throwaway-member.ts` (flows from this worktree by absolute path) | pass, 7 of 7 (throwaway member removed) |
| Home, Me, Nutrition and Chat compared with screenshots from 2026-12-23 | pass (same layout; differences are data: greeting, this week's workouts) |

### Bugs

No new bugs. On the board:

| Id | Severity | Result |
|----|----------|--------|
| BUG-0214 | low | fixed (`fixedIn: fix/mobile-rc-round@88c03d0e`, with a note and screenshots) |
| BUG-0211 | medium | still open, note added: the stats are fixed, the pace name still breaks letter by letter (Change targets and onboarding) |
| BUG-0212 | low | still open, note added: the subtitle is fixed, the title now shrinks to about 4 pt instead of breaking |

### Notes

- **Secure fields on the simulator:** iOS leaves a secure field's keyboard and its dots out of screenshots, so while
  Password (or New password) is focused the keyboard can't be seen in Maestro or `simctl` screenshots, and the field
  looks empty while typing. Show reveals the text. Tapping Password directly behaves the same as "next".
- **AX5, after typing into Password:** after Maestro's `inputText`, the sign-in form ends up scrolled past the
  Password field (4 of 4, with "next" and with a direct tap on Password). Right after "next" it is on screen. It
  couldn't be checked with real key presses, because the secure keyboard can't be tapped by position here. Check it on
  a phone at AX5 (not filed).
- **"Refreshing…" banner:** React Native's dev banner showed now and then. It appears when Metro sees a file change:
  first from this run's screenshots under `.qa-output/` (inside the watched repo), so output was moved to a scratch
  directory, and later from other Metro activity (simulator C). It's not app behaviour.
- **Flow notes, not app bugs:** the ad-hoc AX5 sign-in from the last run taps "Welcome back" after typing the email,
  and the new scroll now moves that text off screen. The AX5 sign-in now uses the keyboard's next key.
  `subflows/sign-in.yaml` still works at the default size. The onboarding ad-hoc flow can't find "Balanced.*" at AX5
  while the word is split across lines.
- Ad-hoc flows are in `.qa-output/recheck-b/flows/` (gitignored).
- AI requests: 1 (ai-coach flow 02). No meal estimate or meal idea was requested.
- Clean-up: the text size is back to `large`. No meals logged today. QA coach chats were deleted with
  `scripts/coach-qa.js` (and `assert-no-chats` passed). The chat flows cleaned up their own rows. All three
  throwaway members were removed by the wrapper.
- Can't test on the simulator: the secure-field keyboard (above), real-device performance, the camera, haptics,
  VoiceOver gestures.
- No secret was printed. Passwords went only through `db/qa/with-fixture-env.sh`, the throwaway wrapper and `-e`;
  `.env` files, the seed and Maestro's debug files weren't read.
