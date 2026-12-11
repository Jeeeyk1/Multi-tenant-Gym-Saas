# Progress — 2026-12-11 (enhancements)

## Chat session handling in the clients (`sec/chat-session-clients`)

### Completed

1. **Chat sockets survive token expiry** (web `lib/chat-socket.ts`, mobile `services/chat-socket.ts`). `auth` is a
   function read on every connection attempt. After a server-side disconnect, or an ack of
   `{ error: 'TOKEN_EXPIRED' }`, the client refreshes through the app's normal path and reconnects with backoff
   (0.5 s doubling, capped at 30 s, 6 tries in a row; the count resets after 10 s connected). A refused refresh
   signs out (web: back to `/`; mobile: `endExpiredSession()` → AuthContext). It works with the current API too,
   which closes a socket with an expired token as `UNAUTHORIZED`. Used by the web chat feed, the member channel
   screen (`ChatThread`) and staff chat.
2. **Web access token no longer in page props.** The chat page doesn't read the cookie. The new server action
   `getChatSocketToken()` returns the session's token at connect time, refreshing it when it has under 60 s left.
3. **Push token removed on sign-out.** Mobile remembers the push registration (gym and token, in SecureStore).
   Sign-out calls `DELETE /gyms/:gymId/members/me/device-token` with `{ token }` before the tokens are cleared. This
   is best effort with a 5 s timeout, and errors (including 404) are ignored. It's skipped when there's no session
   or no registration.
4. **Failed sends are explained.** Member and staff chat show why a message wasn't sent: the server's reason, the
   rules sheet, archived, reconnecting, or no answer within 10 s. The text goes back in the box.
5. **Docs:** `community-chat.md` (client reconnect behaviour).

### Notes

- The mobile chat screens already took the socket URL from `constants/env.ts` (no `localhost` fallback left), and
  release builds without the URL already stop at the configuration error screen. No change was needed.
- Web still hands the access token to browser JS at connect time; a dedicated short-lived socket ticket would need
  an API endpoint.

### Validation

Web typecheck and lint, mobile `tsc` and lint (no new warnings), Playwright e2e 11/11, plus a one-off check that
web live chat connects, sends, and the page HTML holds no JWT. Mobile chat changes were not run on a simulator.
