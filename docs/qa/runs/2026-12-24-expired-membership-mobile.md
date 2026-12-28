# Mobile re-test of BUG-0198 (expired membership is read-only), 2026-12-24

- **Build:** `fix/expired-member-access` @ 57002de3
- **Device:** iOS Simulator, iPhone 17 Pro, iOS 26.4 (QA simulator). The debug app loads JS from this worktree's
  Metro (port 9055).
- **API:** this branch's API on port 9051, `TZ=UTC`, its own database. Gym DEVGYM is in Asia/Manila.
- **Who:** QA agent, following the qa-checkin-home, qa-chat-community, qa-workouts and qa-nutrition-calendar rules.
- **Flows:** run from a git-ignored copy of `apps/mobile/.maestro`, with the Metro and API ports changed to 9055 and
  9051. Ad-hoc flows for the expired checks (`expired/`, `expired-suite/`) live in the same copy and aren't committed.
- **Test data:** made through the API as the active member and staff before expiring:
  - a routine "QA Expired routine" and a meal "QA Expired meal";
  - a weigh-in and a message "QA expired own message";
  - a trainer message "QA expired trainer message";
  - three staff channels "QA Expired joined / open / approval".
- **Membership states:** set in this branch's database (`gym_members.status`, `expiry_date` of the fixture member).
  The member was put back to ACTIVE with expiry 2027-12-23 at the end.

## Run 1: blocked (test environment)

The first attempt stopped during the first area. Metro on 9055 inlined `EXPO_PUBLIC_API_URL` from
`apps/mobile/.env`, which still pointed at the default local API (9001). So the app read from and wrote to another
database than the flows' helper scripts.

- checkin-home 03 and 04 failed twice each because of this.
- Nothing else was tested.
- The environment was fixed: `.env` set to 9051 and Metro restarted with `--clear`. That run is not counted.

## Run 2

### Setup

| Check | Result |
|-------|--------|
| The 9055 bundle's `.env` module says `http://localhost:9051/api/v1` | pass |
| An in-app self check-in and check-out lands in this branch's database, not the default one | pass (row at 20:37:55Z, none in the other database) |

- **Setup on the fresh branch database:** the fixture member had never onboarded there, so it was onboarded once in
  the app. The exercise library was also empty; it was loaded with `db/seeds/seed-exercises.ts`, pointed at this
  database only. Neither is an app bug.

### 1. Regression as an ACTIVE member (Maestro flows)

| Area | Result |
|------|--------|
| checkin-home 01 to 04 | pass (4 of 4) |
| workouts 01 to 04 | pass (4 of 4). A first run stopped at 02 because the "First Step" badge popup (first session in this database) covered Train after Done. With the badge dismiss subflow added after Done in the copy, it passed. That's a flow gap, not a bug. |
| nutrition-calendar 01 | pass (1 of 1), after scenario `clean` |
| chat-community 01 to 06 | pass (6 of 6). 04-announcements missed the new announcement once ("No announcements yet") and passed on a rerun. Counted as a flake, not filed. |

None of the 28 guarded routes or 3 socket events broke an active member's flow.

### 2. BUG-0198 as an EXPIRED member

Each case ran twice through the app: case (a) once by hand-built flows and once as a suite, case (b) twice as a
suite. The API and socket were also called directly in both cases.

- **Case (a), stored EXPIRED:** expiry 2026-12-20. A first look with a future expiry is noted below.
- **Case (b), ACTIVE past its date:** expiry 2026-12-23 while it was 2026-12-24 in Manila and still 2026-12-23 in UTC,
  so the API's own clock had not reached the expiry. `GET /members/me` reported `EXPIRED`.
- **Database:** a row-count snapshot of routines, routine exercises, sessions, deload weeks, meals (count and
  calories), weigh-ins, messages, reactions, channel memberships and open check-ins was taken before and after each
  pass. Nothing changed except the allowed channel leave.

"Refused" means the API's `MEMBERSHIP_NOT_ACTIVE` with "Your membership has expired. Renew it at your gym to
continue." and a Ref, shown as a toast or an inline error, and nothing written. "2+2" means 2 app passes in case (a)
and 2 in case (b).

| Check | (a) stored EXPIRED | (b) ACTIVE past its date |
|-------|--------------------|--------------------------|
| Home shows the expired state | pass 2 of 2: "Expired" pill on the plan card, AI coach entry gone | pass 2 of 2: same, "Expires Dec 23, 2026" |
| Renew path | pass 2 of 2: Check in > View membership > Membership: "Expired 4 days ago", "To renew, visit your gym front desk…", renewal history. The Home plan card isn't tappable. | pass 2 of 2: "Expired 1 day ago" |
| Check-in refused | pass 2 of 2: "Can't check in · Your membership has ended"; no slider. API `MEMBER_NOT_ACTIVE` | pass 2 of 2: same; API `MEMBERSHIP_EXPIRED` |
| Create a routine | pass 2 of 2: refused | pass 2 of 2: refused |
| Edit a routine | pass 2 of 2: refused, exercise count unchanged | pass 2 of 2: refused |
| Delete a routine | pass 2 of 2: refused | pass 2 of 2: refused |
| Start a workout | allowed (client only) | allowed (client only) |
| Finish a workout | pass 2 of 2: "Not saved yet" with the message, Keep editing / Discard; no session row | pass 2 of 2: same |
| Deload week | pass 2 of 2: refused | pass 2 of 2: refused |
| Quick add a meal | pass 2 of 2: refused inline | pass 2 of 2: refused inline |
| Eat it again | pass 2 of 2 (once by hand, once as a suite): refused inline | pass 2 of 2: refused inline |
| Edit a meal | pass 2 of 2: refused inline, calories unchanged | pass 2 of 2: refused inline |
| Delete a meal | pass 2 of 2: refused inline, meal kept | pass 2 of 2: refused inline |
| Weigh-in | pass 2 of 2: refused inline. The first Save tap only closes the keypad. | pass 2 of 2: refused inline |
| AI estimate (Describe it) | pass 2 of 2: "Your membership has expired, so AI features are paused…" | pass 2 of 2: same |
| AI meal suggestion (API) | pass: 403 | pass: 403 |
| AI coach hidden | pass: Home entry gone | pass |
| Chat send | **fail (BUG-0223)**: refused (nothing saved; ack `MEMBERSHIP_NOT_ACTIVE`), but no message; the text just stays in the box. 7 tries. | **fail (BUG-0223)**: same, 2 of 2 |
| Chat react | pass over the socket: refused. The app has no reaction control. | pass over the socket: refused |
| Delete own message | pass 2 of 2: toast "Your membership has expired. Renew it at your gym to continue."; message kept | pass 2 of 2: same |
| Join an open channel | pass 2 of 2: refused | pass 2 of 2: refused |
| Request to join a channel | pass 2 of 2: refused | pass 2 of 2: refused |
| Read chat history, live | pass | pass |
| Report a message | pass (report saved) | pass |
| Block a user | pass (their messages hide) | pass 2 of 2 |
| Unblock a user | pass | pass 2 of 2 |
| Leave a non-General channel | pass 2 of 2: "You left QA Expired joined" | pass 2 of 2 |
| Mark read | pass: unread badge clears; `conversation.read` and `POST /read` ok | pass |
| Badge equip | pass 2 of 2: refused inline | pass 2 of 2: refused inline |
| View workout history, meals, calendar, badges | pass | pass |
| Privacy toggle (Who's here, Show me in this list) | pass: on and off saved | pass: `PATCH /members/me/privacy` 200 |
| Profile edit | pass: `PATCH /members/me/profile` 200 (see the notes) | not repeated |
| Delete account screen reachable | pass 2 of 2 (not confirmed) | pass 2 of 2 |
| Nothing written (DB snapshot) | pass (only the allowed leave changed) | pass |

**Result:** BUG-0198 passes on the mobile app in both cases. One client feedback gap remains (BUG-0223).

### 3. Up-front signal on the screens that write

- **Home:** the plan card shows an "Expired" pill, the AI coach entry is gone, and the card isn't tappable. "Log a
  meal", "Log weight" and the "This week" card are still offered.
- **Check in:** the clearest. "Can't check in · Your membership has ended. Renew or ask about your membership at the
  front desk, then check in again." with **View membership**.
- **Membership:** "Expired N days ago" and "To renew, visit your gym front desk…", plus renewal history.
- **Me:** an "Expired" pill under the name.
- **Train, the routine builder, the active workout, Nutrition, Log a meal (Snap it, Describe it, Quick add, Eat it
  again, Meal idea), Weigh-in, Badges, Browse channels and the chat thread:** no up-front signal. The member finds out
  only when a save is refused.
- **What the refusals look like:** they are clear (a toast, or an inline error with the API's message and a Ref),
  except for chat send (BUG-0223).
- **A whole workout can be logged before it's refused at Finish.** The session is kept as "Workout not saved yet ·
  Tap to retry" on Home until discarded, so nothing is lost.
- `MembershipReadOnlyNote` (the "… paused until you renew it at your gym" notice) isn't rendered by any screen. It's a
  UX gap, not filed as a bug.

### 4. Exploration

- **Membership with a stored EXPIRED status and a future expiry date:** reads "Expired 364 days ago" next to
  "Expires Dec 23, 2027". That's the artificial state from my first setup; with a past expiry it reads correctly
  ("Expired 4 days ago", "Expired 1 day ago"). Not filed.
- **An unsaved workout blocks starting another:** "Last workout not saved yet · Save it before starting another" with
  Open it. That's sensible while expired too.
- **Discarding the unsaved workout works.**
- **Profile edit while expired:** allowed (`PATCH /members/me/profile` 200). In the app the age field couldn't be
  cleared with Maestro, and the resulting invalid age (3130) showed a generic "Failed to save. Please try again."
  rather than the validation reason. That's an existing copy issue, outside this change.
- **Reactions:** the app has no way to add a reaction (the long-press sheet offers Report and Block, or Delete on your
  own message). It only receives them, so "react refused" was checked over the socket.

### 5. After renewal (ACTIVE, expiry 2027-12-23)

Renewal is staff-side, so it was simulated in the database.

| Check | Result |
|-------|--------|
| `GET /members/me` says ACTIVE; Home shows the AI coach again and no expired card | pass |
| checkin-home 02 (self check-in and out) | pass |
| workouts 01 to 04 (create a routine, log and finish, history, discard) | pass (4 of 4) |
| nutrition-calendar 01 (Quick add, delete) | pass |
| chat-community 01 (send a message) | pass |
| Delete a routine and meals through the API | pass (204) |

- **First attempt after renewal:** it hit the sign-in limit ("Too many attempts. Wait a few minutes"), from my many
  API and app sign-ins.
- **workouts 01 on that attempt:** with an older routine still present, it took the See all path and then looked for
  the Train tab on My workouts.
- **nutrition 01:** it needs an empty day, and the QA meal was still logged.
- **After fixing the data and waiting, all passed.** These are flow and test-data limits, not bugs.

### Clean-up

- **Member:** back to ACTIVE with expiry 2027-12-23, presence hidden, profile unchanged, scenario `clean`.
- **QA data removed:**
  - meals and the weigh-in;
  - the routine "QA Expired routine";
  - the "QA …" messages, purged from the database, with their reports;
  - the three "QA Expired …" channels, renamed and archived.
- **Left in place:** the exercise library and the fixture member's onboarding in this database.

## Bugs

- **BUG-0223** (medium, new): chat send by an expired member is refused silently. The text stays in the box and no
  toast appears, although the socket ack is `MEMBERSHIP_NOT_ACTIVE`.
- **BUG-0198:** re-test note added on the board. Status not changed (it's set after merge).

## Notes

- **The first QA run on this simulator overlapped another session's agent.** Its 4/4 instant failures aren't counted.
- **Helper scripts in a shared scratchpad were overwritten by another session.** For a few minutes my database reads
  went to another database, and it looked as if this branch's data had been reset. Nothing was written there. The
  helpers were moved into this worktree's `.qa-output/` and every result above was re-read from this branch's
  database.
- **No AI cost:** the one in-app AI estimate per pass and the meal-suggestion call were refused before reaching the
  provider.

## Correction (2026-12-29)

BUG-0223 was withdrawn as not a bug. A runtime trace and timed screenshots (`docs/qa/runs/2026-12-28-bug-0223-visual.md`)
show the toast "Your membership isn't active, so you can't post in chat right now." at the top for 3.4 s after every
refused send, with the keyboard open or closed. Maestro's text check missed it because `tapOn` waits about 3.3 s for the
screen to settle. So "chat send" above passes too: it is refused, with the toast, and nothing is saved.
