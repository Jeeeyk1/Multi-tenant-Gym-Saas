# Community chat, channels and announcements test runs — 2026-12-11

## Run 1: re-test of the QA round 3 fixes (BUG-0053 to BUG-0064)

- **Build:** `fix/qa-round-3@0f6a17d` (not merged yet; migration 0074 applied)
- **Device:** "FitOps UX" iPhone 17 Pro simulator, iOS 26.4 (Metro on 9005, API on 9001 from this worktree)
- **Who:** `qa-chat-community` agent, 2026-12-11 between 03:25 and 04:25 Manila time

The fixer had already updated flows 01, 02 and 04 for the new labels (`chat-send`, `announcement-close`,
`.*QA Flow notice.*`). No further flow changes were made: flow 01 fails on an app/API bug, not a selector.

Most re-tests ran in a channel staff created for the run ("QA Retest channel", member and trainer joined) because
General can't send on this build (BUG-0094). The trainer seeded 60 "QA older NN" messages there in parallel batches,
so several share the same millisecond. Accounts: the fixture member in the app; staff and the trainer through the API
and the chat WebSocket. Everything this run created (3 channels, 64 messages, 3 announcements, the flow 03 report
and its message) was removed from the local database at the end, and the member's community rules acceptance was
reset to unset, as it was before the run. Nobody is left blocked, and the member's scenario wasn't changed.

| Check | Result |
|-------|--------|
| Flow 01: General → send "QA flow hello" → shown → relaunch → still there | fail (BUG-0094: the text stays in the box, nothing is posted) |
| Flow 02: Browse → Join "QA Flow channel" → post → Channel options → Leave | pass |
| Flow 03: report → staff queue → block → Blocked people → unblock | pass |
| Flow 04: Announcements → "QA Flow notice" → detail → close | pass |
| BUG-0053: channel opens at the newest message, fully above the box; a 3-line message is shown in full after sending | pass |
| BUG-0054: 60 messages; API pages (50 + `before`) cover all 60 ids; the app scrolls up to "QA older 01" and lists all 60 | pass (the spinner is too quick to see locally) |
| BUG-0055: long press own message → Delete message → Delete; the trainer's socket gets `message.deleted` live | pass |
| BUG-0056: Community rules sheet and Channel options open with the keyboard closed | pass |
| Long-press actions sheet while the keyboard is open | fail (BUG-0095, twice) |
| BUG-0057: new announcement has publishAt; no published rows without it; list "0m ago", detail "1m ago" | pass |
| BUG-0058: readAt per person (member set, trainer null); read stays read after a relaunch | pass |
| BUG-0059: Announcements screen has Back and the title "Announcements" | pass |
| BUG-0060: Browse lists a channel created a moment ago on opening, and on pull to refresh from "You're in every channel" | pass |
| BUG-0061: whitespace-only message: REST 400 (spaces, and newline/tab), socket VALIDATION_FAILED | pass |
| BUG-0062: hierarchy: Send labelled "Send"; rows "Unread. QA Second notice. 0m ago"; Close labelled (testID `announcement-close`) | pass (hierarchy only, no full VoiceOver pass) |
| BUG-0063: own deleted message on the right in an outlined bubble; others' on the left under their name | pass |
| BUG-0064: one General, same order on repeated calls; "General (old f096b4d5)" archived; unique index present | pass |
| General: send from the app, and a message from the trainer arriving live | fail (BUG-0094: the socket refuses General's id) |
| Push; reconnect after sleep or a network drop | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0094 | high | General: messages can't be sent and nothing arrives live after migration 0074 (socket rejects the dev General id); the app gives no error |
| BUG-0095 | medium | Chat: the message actions sheet (long press) opens behind the keyboard |

BUG-0053 to BUG-0064 were set to fixed on the board (fixed in branch `fix/qa-round-3`, not merged yet).

### Notes

- BUG-0094 is a regression from the BUG-0064 fix. Migration 0074 kept the seeded General (fixed id `…0008`) and
  archived the generated one. The socket DTOs use strict `@IsUUID()`, which refuses that id, so `join` and
  `message.send` fail with VALIDATION_FAILED. REST accepts it. Real gyms have generated ids, so this probably
  affects only dev and staging data, but flow 01 can't pass until it's fixed. The app hides the failure: the text
  goes back into the box with no message, and the header still says Online.
- Once, the simulator ended up on the Progress calendar halfway through an ad-hoc flow. The other QA agent was
  running Maestro on the other simulator at the time. The cause may be the two Maestro drivers interfering, so
  that step was run again.
- During one ad-hoc step, Maestro tapped "Delete message" while the sheet was behind the keyboard, which typed
  two spaces into the box. That was a side effect of the test, not an app bug.
