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

## Run 2: UX round check

- **Build:** `ux/round-1@4185c1b` (UX round, not merged yet; Metro on 9005 from this worktree, API on 9001)
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4. A second QA agent used the other simulator at the
  same time.
- **Who:** `qa-auth-onboarding` agent, 2026-12-11 between 7:40 and 8:15 am device time

Accounts: the fixture member (flows 01, 02, the Me page), the fixture owner (API only) and two throwaway members
registered by the owner with an expiry date and no plan: `qa+uxonb` (flow 03 and onboarding in light mode at XXL,
activated through the API with a planted token) and `qa+uxact` (activation in the app via
`gymsaasmobile://activate?token=…`, token planted in the local DB). Both were removed through the owner API at the
end. Screens were checked in dark and light mode and at extra-extra-large text after a relaunch.

### Flows

No flow changes were needed.

| Flow | Result |
|------|--------|
| 01-sign-in | pass |
| 02-stay-signed-in-and-sign-out | pass |
| 03-onboarding | pass |

All three passed together in 5 min 23 s.

### Checks

| Check | Result |
|-------|--------|
| "Join your gym" heading (h2, text colour) | pass |
| Sign-in: gym logo on a white 64 pt tile, gym name below | pass |
| Solid primary buttons: Continue, Sign in, Send reset link, Activate account, Account activated → Sign in | pass |
| "Change code": chevron `Icon`, label "Change code" without a glyph | pass |
| Activation in the app (token link) → "Account activated!" with a solid Sign in | pass |
| Code, sign-in and activate screens at XXL (dark) | pass |
| Onboarding welcome, consent, goal and numbers in light mode at XXL | pass |
| Auth screens in light mode (signed out after choosing light) | fail (BUG-0108) |
| Me: regrouped (profile and membership, Fitness profile, Preferences, Account) | pass |
| Me: gym logo tile (48 pt) and name; QR and AI coach rows gone | pass |
| Me: Dark mode switch on in dark mode, off in light | pass |
| Me: Dark mode switch alignment and light-mode off state | fail (BUG-0109) |
| Me: Sign out a plain red row, Delete account a quiet row; footer links separate 44 pt targets | pass |
| Me: VoiceOver labels (hierarchy) without glyphs, Membership card spelled out | pass |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0108 | medium | Light mode, signed out: accent links on the sign-in screens are dark olive on the dark background and the status bar is dark on dark |
| BUG-0109 | low | Me: the Dark mode switch sits too high in its row, and in light mode its off state is almost invisible |

### Notes

- `maestro hierarchy` sometimes returned the other simulator's screen (a progress calendar). Every hierarchy read
  used here was matched against a screenshot of this device.
- Deep links need the lowercase scheme with `simctl openurl` (`gymsaasmobile://`); iOS asks "Open in FitOps?" first.
- The shared `.qa-output/shot.sh` helper was overwritten by the other agent mid-run (different UDID); this run's
  helpers moved to the session scratchpad.
