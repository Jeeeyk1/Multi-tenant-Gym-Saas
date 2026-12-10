# Community chat, channels and announcements test runs — 2026-12-10

## Run 1: first run

- **Build:** `test/qa-new-areas@4710331` (latest develop plus the new QA agent files; no app changes)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (Metro on 9005, API on 9001 from this worktree)
- **Who:** `qa-chat-community` agent, 2026-12-10 between 17:40 and 19:50 Manila time

First run for this area, so the flows are new: `01-send-message`, `02-join-and-leave-channel`,
`03-report-and-block` and `04-announcements` in `apps/mobile/.maestro/chat-community/`. Each sets up and cleans up
its own data through `scripts/chat-qa.js` (staff create the channel and the announcement, the trainer posts the
message to report), so they don't depend on each other. The final run from clean data passed 4/4.

Accounts: the fixture member in the app; staff and the trainer through the API and the chat WebSocket (the trainer
as the second person in General). No throwaway accounts were needed. The API can't delete channels or announcements
(delete archives an announcement) and messages are only soft-deleted, so everything this run created ("QA ..."
messages, 7 channels, 5 announcements, the reports) was removed from the local database at the end, and the
member's community rules acceptance was reset (it was unset before the run). Nobody is left blocked. The fixture
member stays on scenario `clean`.

| Check | Result |
|-------|--------|
| Flow 01: General → send "QA flow hello" (rules sheet accepted) → shown → relaunch → still there | pass |
| Flow 02: Browse channels → Join "QA Flow channel" → post → Channel options → Leave → gone from the Chat tab | pass (after flow fixes, see notes) |
| Flow 03: trainer's message → Report (Spam) → staff queue shows it with the reporter → Block → hidden → Me → Blocked people → Unblock → message back | pass (after flow fixes) |
| Flow 04: Chat → Announcements → new "QA Flow notice" listed → detail with author and text → close | pass |
| Whitespace-only message from the app | pass (Send disabled) |
| Whitespace-only message through the API (REST and socket) | fail (BUG-0061) |
| Long, emoji and link messages; four messages sent quickly | pass |
| Newest message visible on opening a channel and after sending a long message | fail (BUG-0053, 3 of 3) |
| Loading older messages (68 in General) | fail (BUG-0054: stops at the newest 50) |
| Deleting your own message in the app | fail (BUG-0055) |
| Deleted messages' layout | fail (BUG-0063) |
| Trainer's message arrives live over the socket, and after a relaunch | pass |
| Unread count: 2 new messages show "2 unread" after a refresh; opening General clears it | pass |
| Join an open channel, post, leave (with confirmation and its copy) | pass |
| Approval channel: request, cancel, request again, "Waiting for approval", staff approve → joined | pass |
| Archived channel: gone from the member's list, history 404, stale row says "no longer available" | pass |
| A channel created by staff while the member's list is fresh, on the "You're in every channel" state | fail (BUG-0060, twice) |
| Channel order, General without options | pass (two General rows in the dev gym, BUG-0064) |
| Community rules before the first post, accept sends the message | pass |
| Rules sheet and Channel options sheet with the keyboard open | fail (BUG-0056, twice each) |
| Report: reasons, confirmation toast, staff queue with reason and reporter | pass |
| Report own message / block self (API) | pass (422) |
| Block: messages hidden at once, live and after a relaunch; Blocked people; Unblock restores them | pass |
| Member can't moderate: delete others' messages, list or resolve reports, archive, see join requests (API) | pass (403) |
| Gym isolation: another gym's channels, messages, announcements by REST and socket | pass (403 / 404) |
| Announcements: list, pinned first, detail with author | pass |
| Announcements: time since posting | fail (BUG-0057: "20797d ago") |
| Announcements: read state after a refresh | fail (BUG-0058) |
| Announcement published while the member is on the screen | pass on pull to refresh (not live, not asked for by the spec) |
| Announcements screen: a way back | fail (BUG-0059) |
| Accessibility labels in chat and announcements | fail (BUG-0062) |
| Push for an approved join request; reconnecting after sleep or a network drop | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0053 | medium | Channel: the newest message sits under the message box when a channel opens or after sending a long message |
| BUG-0054 | medium | Channel: older messages can't be loaded; only the newest 50 are ever shown |
| BUG-0055 | medium | Chat: a member can't delete their own message |
| BUG-0056 | medium | Chat: the Community rules and Channel options sheets open behind the keyboard |
| BUG-0057 | medium | Announcements: every announcement says "20797d ago" |
| BUG-0058 | medium | Announcements: read ones show as unread again after a refresh or relaunch |
| BUG-0059 | medium | Announcements (News) screen has no back button |
| BUG-0060 | low | Browse channels: "You're in every channel" hides a channel added in the last minute, and can't be refreshed |
| BUG-0061 | low | Chat API accepts a whitespace-only message, which shows as an empty bubble |
| BUG-0062 | low | Chat and Announcements: Send and Close have no accessibility label, and icon glyphs are read out |
| BUG-0063 | low | Chat: deleted messages all show on the left, and your own as a wide yellow bubble |
| BUG-0064 | low | Dev gym has two "General" channels, listed in a changing order; nothing stops a second default channel |

### Notes

- Flow fixes while writing them: the dev gym's two General rows swap places between loads, so flows 01 and 03 open
  General by its row id (`chat-channel-row-<id>`, looked up by the script) instead of by position. The Channel
  options sheet opens behind the keyboard (BUG-0056), so flow 02 taps the empty part of the list first; tapping a
  bubble doesn't close the keyboard. The report toast is brief, so flow 03 checks the staff reports queue through
  the API instead. Maestro refuses a POST without a body, so the script sends `{}`. Leaving Blocked people
  sometimes needed a second Back tap, so flow 03 retries it.
- The flows can't fully remove what they create: deleted messages stay as "This message was deleted", channels
  are archived under a unique name, and announcements are archived. Purge them from the local database now and
  then, or add delete endpoints for QA.
- The community rules switch (`COMMUNITY_RULES_ENFORCED`) is off locally (`required: false`), so the app asks for
  the rules but the API would accept a post without them.
- Sending over REST doesn't reach open chats live (only the socket's `message.send` broadcasts). Both apps send over
  the socket, so this only matters for API clients.
- Not filed: on the Chat tab the pull-to-refresh spinner from the on-focus refresh sometimes leaves an empty gap above
  the rows (seen once clearly); messages show only a time, with no date for older days; reactions aren't shown in the
  member app; a report can't carry the optional note the API accepts.
