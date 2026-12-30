# Community Chat Domain

## Purpose

The Community Chat domain enables real-time messaging within a gym's community.

Each gym has **General**, its default community conversation, where every member is. Staff add more channels that
members browse and join; some need staff approval before a member can join (see Channels).

---

## Transport layers

The chat system has two layers that work together:

| Layer | Used for |
|-------|----------|
| REST API | Loading message history (paginated) |
| WebSocket (`/chat` namespace) | Real-time message delivery and events |

Frontend clients should use both. See `docs/04-api/api-reference.md` for the full protocol.

---

## Core entities

### Conversation

Container for all messages.

Key fields:
- `id`
- `gym_id`
- `type` — `COMMUNITY` (channels) | `DIRECT` | `GROUP` (future); `ConversationType` enum
- `name` — channel name, unique per gym ignoring case (`ux_conversations_channel_name`)
- `description` — optional, up to 200 characters
- `is_default` — true for General, the auto-created community conversation
- `requires_approval` — joining creates a request staff approve or decline
- `archived_at` — set when staff archive a channel
- `created_by`, `updated_at`
- `is_announcement_only` — if true, only staff can post (not enforced yet)

Channels are `type = COMMUNITY`; direct and group chat aren't built.

---

### ConversationMember

Tracks who is in each conversation.

Key fields:
- `conversation_id`
- `user_id`
- `role` — `MEMBER` | `MODERATOR`
- `last_read_at` — used to compute unread count efficiently for large channels
- `is_muted`

Members are enrolled in General when they're registered (one at a time or by bulk invite), and anyone else is
enrolled the first time they use it. Other channels get a row when someone joins, is approved, or (for moderators)
opens the channel. Leaving deletes the row, so `last_read_at` starts again on rejoining.

---

### Message

A single message in a conversation.

Key fields:
- `id`
- `conversation_id`
- `sender_id`
- `reply_to_id` — null for top-level, non-null for thread replies
- `type` — `TEXT` | `IMAGE` | `FILE` | `SYSTEM`
- `content` — null for deleted messages
- `metadata` — JSON (image/file metadata, system event data)
- `is_deleted` — soft delete only
- `is_pinned`
- `sent_at`
- `edited_at`

MVP supports `TEXT` type only.

---

### MessageReaction

One row per user per message per emoji.

Key fields:
- `message_id`
- `user_id`
- `emoji`
- `reacted_at`

Unique constraint on `(message_id, user_id, emoji)`. Toggle semantics — inserting a duplicate removes the existing row.

---

### MessageRead

Per-message read receipts. Used for "seen by" indicators in small group and direct chats.

> **Note:** Not used for the community channel MVP. Community chat uses `conversation_members.last_read_at` instead (more efficient for large channels).

---

## Access rules

| Rule | Detail |
|------|--------|
| Conversation membership required | Users must be in `conversation_members` to read or send. General enrols everyone; other channels need joining or an approved request |
| Moderators read every channel | Staff with `chat.manage` are enrolled in any channel they open (`application/conversation-access.ts`) |
| Archived channels | Hidden from members (404). Moderators can read and delete; nobody posts or reacts (`409 CHANNEL_ARCHIVED`) |
| Active membership to write | An expired (or suspended) membership is read-only: sending, reacting, deleting own messages and joining or asking to join a channel answer `403 MEMBERSHIP_NOT_ACTIVE`, over REST and the socket. Reading, live `join` of rooms they're in, `conversation.read`, reporting, blocking and leaving stay open (core-flows §13) |
| Staff bypass | Staff (no `gym_members` record) can always send. Staff who are also members and whose membership expired can't post or react, but still remove messages with `chat.manage` |
| Soft delete only | Messages are never hard-deleted — content is wiped, `is_deleted = true` |
| Delete permission | Sender can delete own message; staff with `chat.manage` can delete any |

---

## Channels

Every gym has **General** (`is_default`). Staff with `chat.channels.manage` (Owner and Staff) add more channels.

- **General.** Everyone is in it. It can be renamed, but it can't need approval, be archived or be left (a DB check
  constraint backs the first two). New gyms create it as "General"; migration 0069 renamed existing ones. A gym has
  exactly one (`ux_conversations_one_default`, migration 0074, which archived any extra ones as "General (old …)").
- **Joining.** Members see every active channel in `GET /gyms/:gymId/channels` and join an open one straight away. A
  channel that needs approval creates a pending request (`conversation_join_requests`, one pending per person per
  channel). Staff approve (the person joins) or decline it (they can ask again). The person's open app gets a
  `channel.request` event either way. An approval also sends an Expo push to the person's devices: "You're in! You
  can now chat in <channel>." (`ChannelJoinNotifier`). Tapping it opens the channel in the app (`data.screen =
  "channel"`, `conversationId`, `name`). Declines aren't pushed. When staff switch approval off, everyone waiting is let in, and each
  of them gets the same `channel.request` event and push as an explicit approval. There are no notification preferences yet. Members can cancel a pending request and leave
  any channel except General.
- **Moderation.** Staff with `chat.manage` (Owner, Staff, Trainer) read and post in every channel without joining,
  so moderation (delete, the reports queue) works everywhere. Trainers moderate but don't manage channels, the same
  split as `leaderboard.review` and `leaderboard.manage`.
- **Editing.** Name 2–40 characters (trimmed, inner spaces collapsed), unique per gym ignoring case; description up
  to 200 characters. Switching approval off lets everyone waiting in. Up to 50 active channels per gym.
- **Archiving.** Hides the channel from members (list, history, posting) and keeps its messages for moderators, who
  can still read it and remove reported messages. Pending requests for it leave the queue. Staff can restore it.
  Hidden rather than read-only for members, so the apps have no read-only mode to handle and an archived channel
  doesn't stay in everyone's list.
- **Socket.** `join` runs the same check as REST, so it can't get anyone into a channel they haven't joined. Leaving
  takes the person's sockets out of the room; archiving empties it.
- **Account deletion** removes the person's join requests with their other chat rows.

Web: `/dashboard/chat` switches channels and manages them; `/dashboard/chat/requests` is the join-request queue.
Mobile: the Chat tab lists the member's channels with Browse channels; staff mobile chat switches channels. In a
channel, the member app loads 50 messages and older pages as they scroll up; a long press on your own message
deletes it (over the socket, so open chats update), and on someone else's reports or blocks.

---

## Message lifecycle

```
sent → [displayed]
     → [reacted to]
     → [soft deleted] → content wiped, is_deleted = true
                      → render as "This message was deleted"
```

---

## Real-time event flow

```
1. Client connects to WebSocket /chat namespace with the JWT in the handshake auth payload
   (io('/chat', { auth: { token } })); a token anywhere else is not read
2. Server validates token on handshake — invalid tokens are rejected immediately
3. Client emits 'join' for each conversation it needs live events from
4. Server validates conversation membership before allowing join
5. Client sends messages via 'message.send'. Every event payload is validated with the REST DTOs
   (same limits, e.g. 4000 characters; unknown fields refused): a bad payload is acked
   { error: 'VALIDATION_FAILED' }. A gym whose subscription is locked gets { error: 'SUBSCRIPTION_INACTIVE' }
6. Server persists message, then broadcasts 'message.new' to all room members
7. All room members (including sender) receive 'message.new'
8. Delete and reaction events follow the same broadcast pattern
```

**Clients and token expiry.** Web (`apps/web/src/lib/chat-socket.ts`) and mobile
(`apps/mobile/src/services/chat-socket.ts`) pass `auth` as a function, so every connection attempt reads the
current token: web gets it from a server action at connect time (it is not rendered into the page), mobile reads
SecureStore. When the server closes the socket (`io server disconnect`, e.g. after an `error` event with
`TOKEN_EXPIRED` or `UNAUTHORIZED`) or acks an event with `{ error: 'TOKEN_EXPIRED' }`, the client refreshes the
token through the app's usual refresh and reconnects with backoff (0.5 s doubling, at most 6 tries in a row). A
refused refresh token signs the person out as any other expired session does.

---

## Room naming

Rooms are named `conversation:{conversationId}`.

This naming works for all current and future conversation types:
- `conversation:abc` — community channel
- `conversation:xyz` — future direct message between two users
- `conversation:def` — future group chat

Adding new conversation types requires no changes to the gateway.

Each socket also joins `gym-user:{gymId}:{userId}` when it connects. That room is used to leave blockers out of a live
message and to close a person's sockets (account deletion). `ChatSessionsService` reaches these rooms from REST code.

---

## Safety (App Store guideline 1.2)

Apps with user-generated content must let people report content and block users, and must act on reports.

- **Community rules.** `GET /gyms/:gymId/chat/rules` returns the rules (`modules/chat/domain/community-rules.ts`) and
  whether the caller accepted them. Once `COMMUNITY_RULES_ENFORCED=true`, members must accept the current version
  (`POST …/chat/rules/accept`) before posting in community chat (`403 COMMUNITY_RULES_NOT_ACCEPTED`). Staff, including
  staff who are also members, aren't asked. `required` in the response tells the app whether to ask.
  - **Rollout:** the switch is off by default. Turn it on only once the web and mobile builds that show the rules are
    live, because older apps can't accept them and their members couldn't post.
  - Changing the rules means bumping `COMMUNITY_RULES_VERSION`, and everyone accepts again.
- **Report a message.** Anyone who can see a message can report it, with a reason (`ReportReason`) and an optional
  note. Once per person per message; reporting again is a no-op. Your own messages can't be reported. Each new report
  is logged at `warn`.
- **Block a user.** One-way and FitOps-wide: the blocker stops seeing that person's messages, in the history and live.
  The blocked person isn't told and still sees the blocker. Only people in this gym can be blocked.
  - In the history, a reply that quotes a blocked person comes back with the quote hidden (`content: null`,
    `isDeleted: true`).
  - Live events go to the whole room and can't be edited per person. The apps hide blocked people's quotes and
    reactions using `GET …/chat/blocks`.
  - If the blockers lookup fails after a message is saved, it goes to the whole room rather than failing the send,
    because the app would resend and post twice. This is logged at `warn`.
- **Moderation queue** (`chat.manage`): `GET …/chat/reports?page=&limit=` lists messages with open reports, the most
  recently reported first, 20 per page (50 at most). Reports are grouped in SQL, so the counts are always complete.
  - Staff dismiss (keep the message) or remove it. Both close every open report on that message and record who
    reviewed it.
  - Removing soft-deletes the message and closes the reports in one transaction, then sends `message.deleted` to
    open chats.
  - Everyone with `chat.manage` sees who reported each message.
  - Web: `/dashboard/chat/reports` (linked from the chat page's Reports button, which shows the open count) lists
    the queue with Dismiss and Remove message in each row's menu. Remove asks for confirmation.

---

## Unread count

`GET /gyms/:gymId/channels` returns `unreadCount` per channel the caller is in, computed in one query:

```
unreadCount = messages where sentAt > conversation_members.last_read_at,
              sent by someone else, not deleted, not from someone the caller blocked
```

The client updates `last_read_at` by emitting `conversation.read` (or `POST …/read`) when the user opens a channel.

---

## Scalability notes

### Horizontal scaling

The WebSocket gateway uses a Redis pub/sub adapter. When the API runs on multiple instances, events emitted on any instance are relayed through Redis to clients on all other instances. This requires no code changes — the adapter handles it transparently.

### Future direct messages

To add private messaging:
1. Create a `DIRECT` type conversation with two `conversation_members` rows
2. Client joins the conversation room as usual
3. No gateway changes required

### Future group chat

Same as direct messages, with `GROUP` type and more members.

### Future push notifications

Add a `user:{userId}` room in the gateway for server-initiated events that don't belong to a conversation (e.g. membership expiry alerts, renewal reminders).

---

## Integration with other domains

| Domain | Relationship |
|--------|-------------|
| Members | Enrolled in General on registration; join requests removed on account deletion |
| Identity | JWT validated on WebSocket handshake |
| Gym | Each gym has General, created with the gym |
| Staff & RBAC | `chat.manage` moderates every channel; `chat.channels.manage` manages channels (Owner, Staff) |
| Announcements | Separate domain — not delivered through chat |

---

## Error codes (chat-specific)

| Code | HTTP | When |
|------|------|------|
| `CONVERSATION_NOT_FOUND` | 404 | Conversation does not exist in this gym |
| `NOT_CONVERSATION_MEMBER` | 403 | Caller is not in `conversation_members` |
| `MEMBERSHIP_NOT_ACTIVE` | 403 | Member's gym membership is EXPIRED or SUSPENDED |
| `MESSAGE_NOT_FOUND` | 404 | Message does not exist or is already deleted |
| `MESSAGE_CANNOT_DELETE` | 403 | Not the sender and no `chat.manage` permission |
| `COMMUNITY_RULES_NOT_ACCEPTED` | 403 | A member posting in community chat before accepting the current rules |
| `RULES_OUTDATED` | 422 | Accepting a rules version that isn't the current one |
| `CANNOT_REPORT_OWN` | 422 | Reporting your own message |
| `CANNOT_BLOCK_SELF` | 422 | Blocking yourself |
| `USER_NOT_FOUND` | 404 | Blocking someone who isn't in this gym |
| `REPORT_NOT_FOUND` | 404 | Resolving a message with no open reports |
| `CHANNEL_NOT_FOUND` | 404 | No such channel in this gym (or archived, when joining) |
| `CHANNEL_NAME_INVALID` / `CHANNEL_DESCRIPTION_INVALID` | 422 | Name not 2–40 characters / description over 200 |
| `CHANNEL_NAME_TAKEN` | 409 | Another channel in this gym has the name, ignoring case |
| `CHANNEL_LIMIT_REACHED` | 409 | The gym already has 50 active channels |
| `CHANNEL_ARCHIVED` | 409 | Posting, reacting, editing or deciding a request in an archived channel |
| `DEFAULT_CHANNEL_ALWAYS_OPEN` | 422 | Making General need approval |
| `CANNOT_ARCHIVE_DEFAULT_CHANNEL` / `CANNOT_LEAVE_DEFAULT_CHANNEL` | 422 | Archiving or leaving General |
| `JOIN_REQUEST_NOT_FOUND` | 404 | Cancelling with no pending request, or deciding another gym's request |
| `JOIN_REQUEST_ALREADY_DECIDED` | 409 | Approving or declining a request that isn't pending |

---

## MVP scope

Included:
- Community channels: General plus staff-created channels, open or with approval
- TEXT messages
- Emoji reactions (toggle)
- Soft delete
- Unread tracking via `last_read_at`
- Real-time via WebSocket with Redis scaling

Not in MVP:
- Image and file messages
- Direct messaging
- Group chat
- Message editing
- Per-message read receipts (schema exists, not used)
- Push notifications for messages (only an approved join request is pushed)
- Moderation beyond the reports queue (e.g. muting or banning a person from chat)
