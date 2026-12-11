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

## Session summary

Client-side security hardening for web, admin and landing (branch `sec/client-hardening`), and chat session
handling for web and mobile (branch `sec/chat-session-clients`). The API side of the shared contracts is done in
the security stream.

---

## Client hardening (`sec/client-hardening`)

### Completed

1. **Visitor IP on server-side API calls.** New `internalProxyHeaders()` in `@gym-saas/utils` (unit tested). With
   `INTERNAL_PROXY_SECRET` set, every server-side call from web and admin (server components and actions, route
   handlers, the auth client, middleware token refresh) sends `X-FitOps-Internal` and `X-FitOps-Client-IP`
   (`cf-connecting-ip`, else the first `X-Forwarded-For` hop; values that aren't IP-shaped are dropped). Unset:
   nothing changes. Web and admin `lib/internal-api.ts` hold the server-side API URL and the helper.
2. **Server-side calls use `API_URL`** (internal network) everywhere in web; the bundle's `NEXT_PUBLIC_API_URL` is
   only for browser code now.
3. **Image optimizer off** in web and admin (`images.unoptimized: true`, `remotePatterns` removed). Every `<Image>`
   was already unoptimized.
4. **Forgot-password back link** only accepts a code shaped like a gym code or org slug, and encodes it.
5. **Admin route handlers** go through one helper (`lib/admin-route.ts`): writes need a same-origin `Origin`
   (`ADMIN_URL`, or the request host), bodies need a JSON `Content-Type`, path ids must be UUID-shaped. The admin
   session cookie is `sameSite=strict`. The handlers shrank from repeated axios blocks to one line each.
6. **Landing headers** in `apps/landing/public/_headers` for Cloudflare Pages (CSP, `X-Frame-Options: DENY`,
   `nosniff`, `Referrer-Policy`, the existing Permissions-Policy and HSTS); `next.config.ts` reads the same file for
   `next start`. The landing site stays static. (A first version used a nonce middleware; replaced, since it made
   pages render per request on a static Pages host.)
7. **Web sign-in page** takes the gym name from the code lookup only; the `name` query value is ignored and no
   longer added by the code form.
8. **Config and docs:** `.env.example` (web, admin), `docker-compose.prod.yml` (web and admin env lines),
   `infrastructure-security.md` §7. The e2e servers share a random `INTERNAL_PROXY_SECRET` per run.

### Decisions

- **Origin check falls back to the request host** when `ADMIN_URL` is unset, the same rule Next.js uses for server
  actions; cross-site pages can't forge `Origin` or `X-Forwarded-Host`. GET is not checked (no side effects).
- **Landing `script-src` keeps `'unsafe-inline'`.** The built page has ~40 inline Next.js page-data scripts that
  change every build (and on each revalidation of `/`), so a hash list can't stay correct, and a hash next to
  `'unsafe-inline'` would make browsers ignore `'unsafe-inline'` and block them. The other directives are strict.

### Validation

Web, admin and landing typecheck and lint (no new warnings), landing build (all pages static), utils tests,
Playwright e2e 11/11. Landing `next start` in headless Chromium: headers present, pages hydrate, 0 CSP violations.
Admin route handlers return 403 without a matching `Origin`, 415 without JSON, 404 for a non-UUID id.

### Next

- Set the same `INTERNAL_PROXY_SECRET` in the api, web and admin environments once the API side is deployed.
