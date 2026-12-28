# Community chat, channels and announcements test runs — 2026-12-23

## Run 1: release-candidate regression

- **Build:** `qa/rc-2026-12-23@f0eaf9e` (develop at f0eaf9e; API on 9001 and Metro on 9005 from this worktree)
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4, dark mode. The workouts QA agent used the other
  simulator, signed in as the fixture member, and a web QA agent used the same local database at the same time.
- **Who:** `qa-chat-community` agent, 2026-12-23, device time: flows and the first exploration from 01:57 to 02:17;
  the machine then restarted and the run resumed from 16:59 to 20:45 (servers, Docker and the simulator were
  restarted from the same checkout; the app was signed in again)

A regression run for the beta bar: all six flows, then exploration of the main paths and what changed since
2026-12-11 (live chat and `message.deleted` broadcasts, BUG-0132 and BUG-0134; why a message wasn't sent, BUG-0133;
channels and join requests; chat safety, report and block; the abuse limits; the composer at large text, BUG-0127).

Accounts: the fixture member in the app; staff and the trainer through the API and a chat socket client (a helper
in `.qa-output/chat-community/`, which reads the sign-ins from `db/qa/with-fixture-env.sh` and never prints a token).
No throwaway accounts were needed.

### Flows

No flow changes were needed.

| Flow | Result |
|------|--------|
| 01-send-message | pass (1m 49s) |
| 02-join-and-leave-channel | pass (1m 31s) |
| 03-report-and-block | pass (2m 8s) |
| 04-announcements | pass (1m 14s) |
| 05-request-and-cancel | pass (1m 3s) |
| 06-staff-view | pass (2m 22s, live steps included) |

6/6 passed together in 10 min 6 s.

### Checks

| Check | Result |
|-------|--------|
| The trainer's socket message arrives live in the member's open General | pass |
| Staff delete over REST (`DELETE …/messages/:id`): the open bubble changes live (BUG-0132) | pass |
| The trainer deletes over the socket: the open bubble changes live (BUG-0134) | pass |
| Staff remove a reported message from the reports queue (`reports/:id/remove`): the open bubble changes live; the queue listed it with 1 report | pass |
| The member deletes their own message with a long press, keyboard open: the sheet is above the keyboard (BUG-0095), the bubble turns into "This message was deleted", and the trainer's socket gets `message.deleted` | pass |
| Emoji and a link send as typed; three quick sends arrive once each, in order | pass |
| Whitespace only: Send stays disabled in the app; REST 400 and socket `VALIDATION_FAILED`; an unknown socket field is refused | pass |
| 4,001 characters over REST: 400 `VALIDATION_FAILED` | pass |
| A long message: the composer grows to five lines, the bubble wraps in full, the list moves to it after sending | pass |
| History after a relaunch (the machine restart): the member's messages are still there | pass |
| Scrolling up loads older pages: from the newest message back past 216 newer ones to "QA emoji" | pass |
| Unread: two trainer messages show "2" on General after pull to refresh; blocking the trainer drops it to 0 (API and app) | pass |
| Block (API): the trainer's messages, deleted ones included, are hidden on opening General, and a new one isn't shown live | pass |
| Rate limit (30 a minute, REST and socket shared): the app shows "You're sending messages too quickly. Wait a moment, then send it again." and the text stays in the box; the socket acks `CHAT_RATE_LIMITED` at once (BUG-0133) | pass |
| Sending in a channel staff archived while it was open: "This chat is no longer available.", text kept, nothing posted | pass |
| Sending after leaving the channel elsewhere: "You're no longer in this channel, so your message wasn't sent.", text kept | pass |
| Channel order on Chat: Announcements, General, then the others by name; Browse channels shows "N more to join" | pass |
| Request to join: "Waiting for approval" with "Requested" on Chat; staff approve while the member is in General; back on Chat the channel is in the list with no pull | pass |
| A member can't moderate (API and socket): delete someone else's message (403 `MESSAGE_CANNOT_DELETE`, socket the same), read, remove or dismiss reports, create or archive channels, read join requests, create announcements (403 `PERMISSION_DENIED`) | pass |
| Reporting your own message and blocking yourself are refused (422 `CANNOT_REPORT_OWN` / `CANNOT_BLOCK_SELF`) | pass |
| Isolation: another gym's channels, messages, rules and announcements (403 `GYM_ACCESS_DENIED` as that gym; 404 `CONVERSATION_NOT_FOUND` under the member's own gym for read, post and join); socket join, send and read refused with `CONVERSATION_NOT_FOUND` | pass |
| Announcements published by staff while the member is on the screen: on pull to refresh the pinned one is under Pinned, the other under Latest, both "0m ago" and unread | pass |
| Opening the pinned one marks it read, and it stays read after a relaunch while the other stays unread | pass |
| Push; reconnect after sleep or a network drop | not tested (simulator) |

### Bugs found

None. No board entries were changed.

### Notes

- Toasts last 3.2 s and Maestro on this machine often takes longer than that to take a screenshot after a tap, so a
  missed toast in a screenshot isn't proof it didn't show. The rate-limit toast was confirmed with a loop of
  `simctl` screenshots during the tap.
- Messages posted over REST still aren't broadcast to open chats (noted on 2026-12-12; no client sends over REST).
- After unblocking through the API while General was open, the trainer's messages came back only on reopening the
  chat. The spec doesn't ask for this live, and flow 03 checks unblocking from Blocked people.
- A login rate limit refused the member's sign-in (429) after several quick API sign-ins; the helper was changed to
  sign in once per script.
- An Expo "Refreshing…" banner showed once during the run, so something reloaded the bundle from Metro (probably a
  file change in the checkout from another session). The app kept working.
- General's member count moved between 28 and 30 during the run while other agents created and removed accounts.
- The member's community rules acceptance was already set (version 1) when exploration started. Rules aren't
  enforced locally (`required: false`), and it was left as it was.
- Clean-up, in the local database: 225 messages from this run (in General by the fixture member, trainer and staff
  since 17:57 UTC on 2026-12-22, including about 210 "QA rate …" messages from the rate-limit checks, and the flow 02
  channel's message), their 2 reports, the 5 channels this run created ("QA Flow channel …", "QA Flow approval …",
  "QA Explore archive", "QA Explore leave", "QA Explore approval") with their members and the join request, and 3
  announcements ("QA Flow notice", "QA Explore normal", "QA Explore pinned") with their reads. Nobody is left
  blocked. Other agents' "QA R2/R3" rows were left alone. The member's scenario wasn't changed (`clean` was not run,
  as the workouts agent was using the fixture member). The app is signed in as the fixture member, in General.
