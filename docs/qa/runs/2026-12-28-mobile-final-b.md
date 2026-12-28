# Mobile fix round final check — 2026-12-28 (simulator B)

## Run 1: final short check of BUG-0234, BUG-0235 and BUG-0236, and regression at the default size

- **Build:** `fix/mobile-rc-round@663cd1b5` (not merged). Metro on 9005 from the `mobile-fixes` worktree; the API on
  9001 runs develop; the `db/qa` wrappers ran from the develop checkout.
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4 (UDID 001BA59B…), dark appearance
- **Who:** `qa-staff-mobile` agent, 2026-12-28 from 18:05 local time

### Setup

- An earlier run was stopped partway. The simulator was found at the default text size; the app was relaunched. No QA
  messages were left in General, no check-in was open and no PR submission was pending. Older leftovers were cleaned
  up at the end (below).
- Credentials came from `db/qa/with-fixture-env.sh` (and the throwaway member from `db/qa/throwaway-member.ts`) and
  reached Maestro only as `-e` values. Maestro's console output went through a filter that masks the passwords and
  every `Input text` line. Every Maestro command passed `--udid` and ran under a perl alarm time limit. Maestro output
  and ad-hoc flows were kept in the session scratchpad, outside the repo.
- AX5 is `content_size accessibility-extra-extra-extra-large`, and every AX5 check started from a relaunch. Another
  agent used simulator 7BA1A9EC at the same time.
- Data: the trainer posted one "QA" message in General through the API for the unread badge, and one pending PR
  submission ("QA pending badge") was inserted in the local database for the staff Leaderboard badge. Both were
  deleted afterwards.

### Fix re-tests (AX5)

| Check | Result |
|-------|--------|
| BUG-0234: staff dock reads Home, Check-ins, Members, Announce and More in full, including the selected tab | pass, 3 of 3 relaunches (each tab seen selected; labels stay at the fixed 11 pt; `maestro hierarchy` gives the full names) |
| BUG-0235: Dashboard shows four full-width tiles, "Total members" on one line, "7 days" clear of the icon | pass, 3 of 3 |
| BUG-0235: Dashboard at the default size is two by two, as before | pass |
| BUG-0236: General's unread count whole in its badge, as the member | pass, 2 of 2 ("1"; label "General, 29 members, 1 unread") |
| BUG-0236: staff Leaderboard pending count badge (Config tab selected; it's hidden on Pending) | pass, 2 of 2 ("1" whole) |
| Member dock at AX5 (seen on the Chat tab) | pass |

### Flows at AX5

| Flow | Result |
|------|--------|
| auth-onboarding/01-sign-in | pass, 2 of 2 |
| checkin-home/01-home-and-qr | pass, 2 of 2 after a flow change (failed 2 of 3 before it, flow only; see Notes) |

### Regression (default size)

| Flow | Result |
|------|--------|
| staff-mobile/01–04 | pass, 4 of 4 |
| checkin-home/01–04 (with the flow 01 change) | pass, 4 of 4 |
| auth-onboarding/01–07 through `db/qa/throwaway-member.ts` | pass, 7 of 7 (throwaway member removed) |
| chat-community/01-send-message | pass |
| Staff Dashboard, Check-ins and Members spot-check | pass |

### Other checks at AX5

| Check | Result |
|-------|--------|
| Staff Members list: names and membership numbers readable | fail (BUG-0238, 2 of 2) |
| Staff Check-ins empty state: text centred with side margins | fail (BUG-0239, 2 of 2) |

### Bugs

| Id | Severity | Result |
|----|----------|--------|
| BUG-0234 | low | fixed (`fixedIn: fix/mobile-rc-round@663cd1b5`, with a note and screenshots) |
| BUG-0235 | low | fixed (`fixedIn: fix/mobile-rc-round@663cd1b5`, with a note and a screenshot) |
| BUG-0236 | low | fixed (`fixedIn: fix/mobile-rc-round@663cd1b5`, with a note and screenshots) |
| BUG-0238 | medium | new: staff Members list at AX5 shows only initials, status and expiry; names and membership numbers aren't drawn (VoiceOver labels complete) |
| BUG-0239 | low | new: staff Check-ins empty state at AX5, the subtitle is left-aligned at the screen's edge under a centred title |

### Notes

- **Flow change (`checkin-home/01-home-and-qr.yaml`, not committed).** The stopped run's edit (25 s for each scroll to
  Today, AI coach and Who's here) is kept: the scrolls pass at AX5 and at the default size. With it alone the flow
  failed 2 of 3 at AX5 at the Check in tab: debug builds can show React Native's "Open debugger" warning toast over
  the dock for a few seconds after signing in. It isn't in the view hierarchy, and when the tab tap lands on it the app
  stops answering taps for a while, so all three tries in `subflows/open-checkin.yaml` missed. The flow now scrolls
  back to the greeting before opening the tab, which gives the toast time to go. With that, 2 of 2 at AX5 and pass at
  the default size. Dev builds only, so not filed. The same toast made ad-hoc staff tab taps lag right after sign-in.
- **Ad-hoc flows** (scratchpad): staff sign-in by the keyboard's keys, then the Dashboard tiles and every tab; the
  member Chat tab; the staff Leaderboard (scrolled to with `centerElement`, since a row found under the dock gets the
  dock's tap).
- **Clean-up:** the trainer's QA message and the QA PR submission deleted; staff-mobile/04 and chat flows archived
  their notices, and the archived "QA " announcements (including four older ones from 2026-12-23/24) were purged from
  the local database; two older throwaway members (`qa+throwaway-…`, from 2026-12-23/24) were removed; no open
  check-ins. Text size back to `large`; the app is signed in as the fixture member (chat-community/01 ran last).
- No secret was printed. Passwords went only through `db/qa/with-fixture-env.sh` and `-e`, with the console output
  masked. No `.env` file, the seed, or Maestro's `commands.json`/`maestro.log` was read.
