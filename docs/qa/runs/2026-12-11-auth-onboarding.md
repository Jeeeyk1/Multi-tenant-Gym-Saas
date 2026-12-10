# Sign-in, account access and onboarding test runs — 2026-12-11

## Run 1: QA round 3 re-test

- **Build:** `fix/qa-round-3@0f6a17d` (fixes not merged yet; API on 9001 from this branch, migration 0074 applied)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (Metro on 9005 from this worktree)
- **Who:** `qa-auth-onboarding` agent, 2026-12-11 between 03:25 and 04:30 Manila time

A re-test of BUG-0046 to BUG-0052 and BUG-0090, plus the scripted flows and light exploration around the fixes.

Accounts: the fixture member (flows 01 and 02), the fixture owner (registering and removing throwaways, API only),
the fixture trainer (BUG-0090, nothing saved), and four throwaway members registered by the owner with an expiry
date and no plan: `qa+r3onb` (flow 03 and the numbers step), `qa+r3noplan` (active, 6 days left), `qa+r3exp`
(set to EXPIRED in the local DB, as `MembershipExpiryJob` does) and `qa+r3act` (activation in the app). Activation
tokens were planted in the local DB as before. `qa+r3noplan` and `qa+r3exp` were marked as onboarded in the DB so they
land on Home. All four were removed through the owner API at the end. The fixture member wasn't changed.

| Check | Result |
|-------|--------|
| Flow 01: wrong code shows "We couldn't find that gym code…"; lowercase accepted; sign in → Home | pass |
| Flow 02: reopen stays on Home; Sign out → gym code screen; reopen stays signed out | pass |
| Flow 03: throwaway member through onboarding (kg ↔ lb switch) → Home; saved weight 84.00 | pass |
| BUG-0046: no plan, 6 days left → Home (Plan "—", Days left 6) | pass |
| BUG-0046: no plan, expired → Home with "Expired"; relaunch → Home; Train, Check in, Chat, Me and Membership render | pass |
| BUG-0046: open check-in after a self check-in; announcement times | not tested (self check-in needs a gym QR scan) |
| BUG-0047: Sign in after activating, no stored code → code screen | pass |
| BUG-0047: "Already activated? Sign in", no stored code → code screen | pass |
| BUG-0047: login route opened by link with no stored code → code screen; with a code → login, Change code → code screen | pass |
| BUG-0047: app on login, activate link → "Already activated? Sign in" → Change code | fail (BUG-0047: nothing happens, 5 taps, 3 times) |
| BUG-0047: reused token message | pass ("This activation link has expired or was already used…") |
| BUG-0048: number pad open, tap Age, Height, Current weight in turn | pass (form scrolls; each field gets its digits) |
| BUG-0048: Done bar and dragging close the pad | pass |
| BUG-0049: "dev-org" on the code screen | pass ("That's an organisation code…") |
| BUG-0049: API gym sign-in with dev-org: 404 GYM_CODE_NOT_FOUND, not counted for lockout (9 failures + 3 dev-org, then the right password → 200) | pass |
| BUG-0050: 74 characters → "Password must be at most 72 characters."; 7 → "at least 8" | pass |
| BUG-0050: "Already activated? Sign in" link | pass |
| BUG-0051: 181 cm / 84 kg → lb · ft → kg · cm unchanged; saved 181 / 84.00 | pass |
| BUG-0052: activate title, check mark and full-width Sign in | pass |
| BUG-0090: trainer → Switch to member view → "Back to staff view" → staff Dashboard; relaunch stays in staff | pass |
| Me tab header | fail (BUG-0096) |

### Bug verdicts

| Id | Verdict |
|----|---------|
| BUG-0046 | fixed (in the PR) |
| BUG-0047 | still open: Change code is a dead end after "Already activated? Sign in" when the app was already on login |
| BUG-0048 | fixed (in the PR) |
| BUG-0049 | fixed (in the PR) |
| BUG-0050 | fixed (in the PR) |
| BUG-0051 | fixed (in the PR) |
| BUG-0052 | fixed (in the PR) |
| BUG-0090 | fixed (in the PR) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0096 | low | Me tab: the avatar initials are clipped at the top |

### Notes

- This simulator had the hardware keyboard connected, so number fields showed only the Done bar. The software
  keyboard was turned on (Cmd+K on this device's window) to check BUG-0048 with the pad really open. Flow 03 passes
  either way. Its swipe before Current weight is no longer needed but is harmless, so the flow wasn't changed.
- With two simulators running, `maestro --udid … hierarchy` returned the other simulator's screen (a chat channel).
  `maestro test` and its screenshots used the right device. This run relied on screenshots and assertions.
- Opening a deep link while the app isn't running can't be tested on this debug build: it starts with
  "No script URL provided" because the link launch doesn't pass Metro's address.
- After `03-onboarding` resets a member, the numbers step is pre-filled with the saved values. Ad-hoc typing
  appended to them (3030, 180181 cm, 8484 kg), and the limit messages showed correctly for each.
- Secure text fields can't be found by their label once filled, so the activation check restarted the screen
  rather than editing them.
