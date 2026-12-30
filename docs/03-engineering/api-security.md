# API Security Standards

Rules every API change must follow. The API is the security boundary for all clients: web, admin
and mobile only make the UI convenient, and anything they check is re-checked here.

Infrastructure controls (Cloudflare, network, secrets, backups) are in
`docs/deployment/infrastructure-security.md`. Tenancy rules are in `docs/01-architecture/multi-tenancy.md`
and roles in `docs/01-architecture/auth-and-rbac.md`.

---

## 1. Authentication

### Token types

| Type | Issued by | Audience | Access life | Refresh |
|---|---|---|---|---|
| `gym` (member, staff, trainer, owner) | `POST /auth/gym/login` | gym API | 15 min | 7 days, rotating |
| `org` (organisation owner) | `POST /auth/org/login` | org API | 15 min | 7 days, rotating |
| `system_admin` | `POST /auth/admin/mfa/verify` (after `/auth/admin/login`) | admin API | 1 h | none; log in again |

- Gym and org tokens are signed with `JWT_SECRET` and carry `aud: "app"`. Admin tokens are signed with
  **their own secret** (`JWT_ADMIN_SECRET`) and carry `aud: "admin"`. A guard that accepts gym or org
  tokens rejects an admin token, and the reverse. Admin access to gym data goes through `/admin/*`
  routes, which are audited, not through the gym routes.
- Every token carries `iss` (`JWT_ISSUER`, default `gym-saas-api`), `aud`, `sub`, `type`, `iat` and `exp`,
  and verification checks all of them. Algorithm is pinned to `HS256` on verify.
- All signing and verifying goes through `AccessTokenService` (`common/auth/access-token.service.ts`):
  `verifyUser` (JwtAuthGuard, GymAccessGuard, SubscriptionStatusGuard, chat socket connect),
  `verifyAdmin` (SystemAdminGuard), `verifyAdminMfa` (the admin MFA routes). No code calls
  `JwtService.verify` directly.
- `JWT_SECRET` and `JWT_ADMIN_SECRET` are at least 32 characters and must differ; config validation
  enforces both. Changing either, or `JWT_ISSUER`, signs everyone out.

### Refresh tokens

- Opaque random values (`randomBytes(48)`), stored as a SHA-256 hash, never in plain text.
- **Rotation with reuse detection:** each refresh revokes the presented token (a conditional update, so
  only one of two simultaneous requests wins) and stores the new one in the same transaction; the old
  row gets `replaced_at`. Presenting a rotated token again more than 30 seconds later means it was
  copied: every active refresh token of that user is revoked (the family is the user), a warning with
  the user id is logged, and the answer is the usual `401 TOKEN_INVALID`. Within 30 seconds it is
  treated as the same client refreshing twice and only refused. Tokens revoked by sign-out, a password
  reset or a deactivation are simply refused.
- Refresh re-reads the user's current state: an inactive or deleted user, deactivated staff, a
  suspended, deleted or removed membership, a gym that isn't `ACTIVE` and an organisation that isn't
  `ACTIVE` get no new access token (staff whose own membership is suspended still get a staff token,
  without the member role).
- **Absolute session lifetime:** a session ends 30 days after its sign-in, however often it is
  refreshed. The sign-in time travels with each rotated refresh token (`sessionStartedAt` in its
  context), and a rotated token never expires later than that (`identity/domain/session-lifetime.ts`).
- **Subscription lock:** a gym whose subscription is locked gets 402 on its routes from
  `SubscriptionStatusGuard`: gym tokens for the token's gym, organisation tokens on routes with
  `:gymId` for the gym in the URL. Routes marked `@AllowInactiveSubscription` (billing) stay open, and so
  do organisation routes without a gym.
- **Expired memberships are read-only:** member write routes and chat socket events carry
  `@RequireActiveMembership()`, and `ActiveMembershipGuard` answers `403 MEMBERSHIP_NOT_ACTIVE` unless the caller's
  own membership at the gym is ACTIVE now (`effectiveMemberStatus`, so before the expiry job too). It runs after
  `JwtAuthGuard` (handler-level) and fails closed without a user. A new member write route needs the decorator;
  `expired-membership.int-spec.ts` sweeps every gym write route and fails for one that is neither refused nor on
  its allowed list.
- Suspending a gym (admin) revokes every refresh token issued for it and closes all its chat sockets.
- Deactivating staff, removing a staff member's last role, suspending or removing a member, and a
  member deleting their account revoke that person's refresh tokens for that gym
  (`SessionRevocationService`) and disconnect their chat sockets for that gym on every instance. The
  access token they hold lasts at most 15 more minutes.
- **Gym tokens are checked on every request.** The access a gym token was issued for must still
  exist (`gymSessionEnded` in `common/auth/member-session.ts`): the user is active and not deleted; a
  token with a staff role needs an active `gym_staff` row that still holds a role; a member-only token
  needs a membership that signs in (not removed, `SUSPENDED` or `DELETED`). Otherwise `GymAccessGuard`
  answers `401 SESSION_ENDED` on every `/gyms/:gymId/...` route, and `SocketSessionGuard` refuses chat
  socket events with `{ error: 'SESSION_ENDED' }` and closes the socket. One lookup on a unique
  `(gym_id, user_id)` index with the user joined, no cache. A token with a staff role is judged on its
  staff access only: staff whose membership ends keep their staff access (their next refresh drops the
  member role), and a deactivated trainer who is also a member is refused until they sign in again as a
  member.
- **Chat sockets** are authenticated when they connect, so they get extra rules: at connect, and again
  once the socket is in its rooms, the gym must be active and the token's access must still exist (as
  above); the socket is closed at the token's expiry (`error` `{ code: 'TOKEN_EXPIRED' }` first) and
  events after expiry are refused (`SocketSessionGuard`). Sockets are also closed on sign-out, when refresh-token reuse revokes a
  user's sessions (all gyms), when any staff role is removed, and when a role's settings change.
- Gym sign-in with the right password but only a suspended membership answers
  `403 MEMBERSHIP_SUSPENDED`; a wrong password never reveals the suspension.

### Passwords

- 8–72 characters (bcrypt ignores bytes past 72; `ActivateAccountDto` and `ResetPasswordDto` refuse
  longer).
- Not a common password: every DTO that sets a password uses `@IsNotCommonPassword()`
  (`identity/presentation/dto/password-rules.ts`), which refuses, case-insensitively, the 8+ character
  entries of SecLists' `10k-most-common.txt` (MIT licensed, bundled in `common-passwords.ts`).
- bcrypt cost 12.
- Login errors are uniform: the same message and similar timing for a wrong email and a wrong password.
  When there is no account (or no organisation, or no password yet), the password is still compared
  against a dummy bcrypt hash (`identity/domain/password-check.ts`). Organisation membership is checked
  after the password. `POST /auth/forgot-password` answers before the lookup, token and email run (they
  continue in the background and log failures), so known and unknown emails answer alike.
- Per-account limits (`LoginLockoutService`), counted per email (stored as a hash) and per login type
  (org, gym, admin):
  - 10 failed logins for one account **from one IP** within 15 minutes: that IP waits 15 minutes for
    that account. Someone who knows an owner's email can't lock the owner out from elsewhere.
  - 100 failed logins (20 for system admins, whose code step counts too) for one account from all IPs
    together within 15 minutes: the account waits
    15 minutes for everyone (caps a spray from many IPs).
  - 30 attempts per account per minute, whatever the outcome.
  - Each attempt is counted before the password is checked (an atomic increment) and given back if it
    turns out not to be a failure, so a burst of parallel requests can't get past the limit.
  - A successful login clears the IP's count. While locked, every attempt gets
    **429 "Too many attempts, try again later."**, even with the right password, and an email with
    no account is treated the same way.
- **MFA (TOTP)** is required for system admins (offering it to gym owners is a later step). The admin
  password step returns a 5-minute `mfaToken` (`aud: "admin-mfa"`, admin secret), never an admin token;
  the admin token comes from `/auth/admin/mfa/verify` (or `/enable` on first sign-in). Secrets are
  AES-256-GCM encrypted with `MFA_ENCRYPTION_KEY`; a code is accepted once (last used time step is
  stored); 10 single-use backup codes are stored as SHA-256. Wrong codes count toward the per-account
  lockout, and a correct password alone doesn't reset that count. Recovery when an admin loses both:
  `pnpm db:reset-admin-mfa <email>` (deploy guide).

### One-time tokens (invite, activation, password reset)

- `randomBytes(32)`, stored hashed, single use, short life (reset 1 h, invite 7 days — `INVITE_EXPIRY_DAYS` in `common/auth/invite-expiry.ts`).
- Using a link is a conditional update (`is_used = false`, not expired) that must change exactly one row,
  in the same transaction as the password change, so two requests with one link can't both succeed. The
  same transaction cancels the user's other open invite and reset links.
- **Sent by email only. Never returned in an API response**, not even to the admin or staff member who
  triggered it. If someone needs to resend, they call a resend endpoint that emails again.

---

## 2. Authorization

### Fail closed

- Auth is opt-in per route today, so **every new controller declares its guards**. A route without
  `JwtAuthGuard` is public, and must be listed in the public routes table below with a reason.
- `GymAccessGuard` protects routes with a `:gymId` param. Gym-scoped routes must live under
  `/gyms/:gymId/...` with exactly that param name, or the guard does not run.
- Permission checks use `assertPermission` / `assertGymAccess` from `common/auth/authorization.ts`.
  A non-gym token never passes a gym permission check implicitly: org tokens pass (GymAccessGuard has
  scoped them to their own gyms), and any other token type fails closed.

### Tenancy

- The **token** defines the tenant (`gymId`, `organizationId`, `sub`), never the body or query.
- **Every secondary id is scoped.** When a route takes a `memberId`, `conversationId`, `replyToId`,
  `planId`, `badgeId`, `exerciseId`, `invoiceId` or similar, look it up together with the gym:
  `findFirst({ where: { id, gymId } })`. Looking up by `id` alone and then checking is how
  cross-tenant leaks happen.
- "Self" routes (`/members/me`, `/members/:memberId/...` for the member themself) compare the record's
  user id with `caller.sub`, not with another value from the request.
- A record that belongs to another gym returns **404**, not 403, so ids can't be probed.

### Public routes

Public routes are the attack surface. Each one is rate limited and returns the minimum data.

| Route | Why public | Limit |
|---|---|---|
| `GET /health` | Uptime checks | Returns status only, no versions |
| `POST /auth/*/login`, `/auth/admin/mfa/{setup,enable,verify}`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/activate`, `/auth/refresh` | Sign-in flows | Auth throttle + per-account lockout |
| `POST /auth/resolve-code`, `GET /gyms/:code` | Branded login page | Per-IP limit; name, colours and logo only |
| `GET /public/plans`, `POST /public/chat`, `POST /public/signup-requests` | Landing site | Per-IP limits, length caps |

Adding a public route means adding it to this table in the same PR.

---

## 3. Input validation

- Every body, query and param has a DTO class with `class-validator` rules. The global `ValidationPipe`
  runs with `whitelist` and `forbidNonWhitelisted`, so unknown fields are rejected.
- Every string has a `@MaxLength`, every array an `@ArrayMaxSize`, every number a `@Min` / `@Max`.
- Paginated lists take a query DTO (`PageQueryDto` / `LimitQueryDto` in `common/dto/pagination-query.dto.ts`
  or their own): whole numbers in range, never a raw `Number(query.limit)`.
- Enums use `@IsEnum()` with the enum from `common/enums/` (see CLAUDE.md).
- Emails are trimmed and lower-cased: `@NormalizeEmail()` on every DTO field that takes one and
  `normalizeEmail()` in every repository lookup or write (`common/dto/normalize-email.ts`). The
  database enforces one account per email whatever its case (unique index on `lower(email)`, migration 0076).
- **WebSocket events validate too.** Gateway handlers take DTO classes and use
  `@UsePipes(new ValidationPipe(...))`; a TypeScript interface does not validate anything at runtime.
- Raw SQL uses Prisma's tagged templates (`$queryRaw\`...\``) only. `$queryRawUnsafe` is not allowed.

---

## 4. Rate limiting

- The client IP comes from **one helper** (`ClientIpService`) that trusts only the proxy in front of
  the app: `req.ip` with Express `trust proxy` set for that hop, or `CF-Connecting-IP` when
  `TRUST_CF_CONNECTING_IP=true` (the API is reachable through the Cloudflare tunnel only). Never read
  the first value of a client-supplied `X-Forwarded-For`.
- **Internal callers.** The web and admin servers call the API server-side for visitors (sign-in,
  refresh). They send `X-FitOps-Client-IP: <visitor IP>` and `X-FitOps-Internal: <INTERNAL_PROXY_SECRET>`.
  The visitor IP comes from `CF-Connecting-IP` only (`visitorIp` in `packages/utils`), never `X-Forwarded-For`.
  The API uses `X-FitOps-Client-IP` only when `X-FitOps-Internal` matches the secret (constant-time
  compare) and the value is a valid IP; otherwise the rules above apply. `INTERNAL_PROXY_SECRET` is
  optional (at least 32 characters); when unset both headers are ignored.
- Per-IP limits count an IPv6 client by its /64 network (`ipRateLimitSubject`), because one customer usually
  holds a whole /64: the auth throttle, the per-IP sign-in lockout, the sign-up form and the landing chat.
- Auth routes (`@AuthThrottle()`): 10 attempts per minute per IP and route, plus the per-account
  limits above. `/auth/refresh`, `/auth/resolve-code` and `GET /gyms/:code` allow 30 per minute, because real
  clients call them on every app start.
- `POST /auth/forgot-password`: besides the route throttle, at most 3 reset emails per email address per hour
  (counted on a hash of the normalised email, for every address whether or not it has an account). Over the
  limit the route answers the same `204` and sends nothing, so it reveals nothing about the account. The bucket is keyed by the route handler (controller and method), not
  the request path, and Express matches paths exactly (`case sensitive routing` and `strict routing`
  in `configure-app.ts`), so another spelling of a path never gets a fresh bucket.
- Expensive routes (AI, uploads, bulk import, insights): a limit per user (`caller.sub`), plus the
  monthly AI allowance. Photo uploads (meal photos, PR proof): 30 an hour and 100 a day per person and
  kind (`UploadLimits`). The staff assistant reserves each question against the person's daily limit
  under a lock before calling the model (like member AI), so parallel questions can't go over.
- Chat: 30 messages and 60 reactions per person per minute, counted in the use cases so REST and the
  socket share the counter (`ChatRateLimits`); a reaction is exactly one emoji, at most 6 different
  ones per person per message.
- Public landing chat: per IP (an IPv6 /64 counts as one address, `ipRateLimitSubject`), plus a daily
  budget across all visitors (`LANDING_CHAT_DAILY_BUDGET`, default 2000 replies, then 429). Each reply's
  token use is logged with a short hash of the visitor, not the address.
- Public sign-up form (`POST /public/signup-requests`): 5 an hour per IP, plus a daily cap across all
  visitors (`SIGNUP_REQUEST_DAILY_CAP`, default 200, then 429 `SIGNUP_DAILY_CAP_REACHED`), because each
  request emails the team.
- AI calls: every provider client (text, vision, staff assistant) has a timeout (`AI_TIMEOUT_MS`, default
  60 s; a feature may set a shorter one) and never retries on its own (`maxRetries: 0`). A retry would be
  billed again without the cost caps counting it; the app offers the person a retry instead.
- Routes that reveal whether an email has an account are limited per gym: registering a member
  (100 an hour), the spreadsheet preview (20 an hour) and the spreadsheet import (5 an hour). Preview and
  import only name people already in this gym; a row that fails for any other reason gets the same generic
  reason, so an account at another gym isn't revealed.
- There is no global default limit across all routes; each sensitive route has its own.
- Counters use an atomic Redis operation (`INCR` + `EXPIRE` in one Lua script, see `RateLimiterService`).

---

## 5. File uploads

- Every upload has a size limit and a file-type check on the **content** (magic bytes), not only the
  client's `mimetype` or the filename. Image routes use `common/uploads/image-file.ts`: `imageMimeFilter`
  in the `FileInterceptor` and `ImageFilePipe` on `@UploadedFile()`. Photos (PR proof, food): JPEG, PNG,
  WebP, HEIC. Logos: JPEG, PNG, WebP. Anything else answers `400 UNSUPPORTED_IMAGE`.
- Images go to Cloudinary with `resource_type: 'image'`; SVG is not accepted.
- Spreadsheet imports are parsed by a maintained library with row and column limits: the bulk member
  import (`members/application/bulk-invite/spreadsheet-parser.ts`) reads .xlsx with `exceljs` and .csv
  with its own RFC 4180 reader; at most 2,000 members and 50 columns, and an .xlsx that unpacks to more than 50 MB is refused before it
  is opened: both the sizes its zip directory declares and the bytes its entries really inflate to are
  checked (inflation stops at the limit), and the zip directory must be exactly what it declares (no extra
  or shifted entries the reader would see but the check wouldn't). Old binary .xls is not accepted.
- Each upload route checks the caller's permission like any other write.

---

## 6. Outbound requests

- The API only fetches URLs it built itself or that point to an allow-listed host (Cloudinary).
  User-supplied URLs are never fetched directly, which prevents server-side request forgery (SSRF)
  into the server's private network.
- Every outbound call has a timeout and a response size limit.
- Meal photo analysis only downloads a URL the member got from `POST .../ai/food-photo` (our
  Cloudinary account, that member's folder; `StoragePort.isOwnImageUrl`). `downloadImage` refuses
  redirects and non-image responses, and stops at 10 seconds or 10 MB.
- Provider base URLs come from `ConfigService` (see CLAUDE.md), so a test env never points at prod.

---

## 7. Responses, errors and logs

- Responses are mapped from the use case result. Never return a raw Prisma row, because it may hold
  password hashes, tokens or internal ids.
- Errors go through `GlobalExceptionFilter`: a stable code, a message, the request id. No stack traces
  or SQL in production responses.
- Logs never contain passwords, tokens, `Authorization` headers or health data. Log ids, not content.
  Where an email must appear (a failed send), it is masked with `maskEmail` (`j***@e***.com`).
- Every change made through the admin API writes an entry to `admin_audit_log` (migration 0079):
  gym create and status, trial extend, owner invite resend, sign-up request status and convert, landing
  plan create, update and delete, billing plan AI caps, invoice verify and reject, and organization
  create. An entry holds the admin id (from the token), an `AdminAuditAction`, the target type and id,
  `before` and `after` JSON, the client's IP subject (IPv4 or IPv6 /64; null when the address isn't a valid IP)
  and the request id.
  - `before`/`after` hold ids, statuses, dates and amounts only, never secrets, tokens, names, emails or
    free-text notes and reasons.
  - Every entry is written in the same transaction as its change, so there is no admin change without its
    entry: if the entry can't be written, the change rolls back. The use case passes
    `AdminAuditService.inTransaction(actor, entry)` (the entry, or a function building it from the change's
    result) to the repository method, which runs it in its transaction after the write, only when something
    changed.
  - The table is append-only: a trigger refuses UPDATE, DELETE and TRUNCATE, and no route edits or
    deletes entries. `GET /admin/audit-log?page&limit&targetType&targetId` lists them, newest first
    (`SystemAdminGuard`).
  - A new admin route that changes something adds an `AdminAuditAction` and writes an entry.

---

## 8. Headers and CORS

- `helmet()` stays on (HSTS, nosniff, frame options, CSP).
- CORS allows only the origins in `CORS_ORIGINS` (exact origins, no wildcards) with credentials.
  The WebSocket adapter uses the same list.
- WebSocket clients send the token in the `auth` payload of the handshake, not the query string,
  because query strings end up in proxy logs. The gateway reads it from there only.
- Socket event payloads go through the same validation as REST bodies (DTOs, whitelist), and the
  subscription lock applies to socket events (global guards don't run for gateways, so the chat
  gateway applies `SubscriptionStatusGuard` itself). `message.send`, `message.react` and `message.delete` also
  carry `@RequireActiveMembership()`, as their REST routes do.

---

## 9. New endpoint checklist

Copy into the PR description for any new or changed route.

- [ ] Guards declared; if public, added to the public routes table with a limit
- [ ] Tenant comes from the token; every secondary id is looked up with `gymId`
- [ ] Permission checked with `assertPermission` (or the self check for member routes)
- [ ] A member write (logs, posts, changes the member's activity) has `@RequireActiveMembership()`, or is on the
      expired sweep's allowed list with the reason (`expired-membership.int-spec.ts`)
- [ ] DTO with max lengths, array sizes and enums; socket handlers validated too
- [ ] Response mapped; no tokens, hashes or other gyms' data
- [ ] Rate limit for anything expensive or unauthenticated
- [ ] Tests: wrong gym → 404, missing permission → 403, no token → 401

## 10. Testing

- Unit specs cover the permission and scoping branches of each use case.
- The integration suite on real Postgres runs a **cross-tenant sweep**: two gyms, a token from gym A
  against every `/gyms/:gymId` route of gym B, expecting 403 or 404 everywhere, and gym B's record ids
  in gym A's URLs, expecting 403 or 404. `pnpm --filter @gym-saas/api test:int`; how it works and what
  to add for a new route is in [testing.md](./testing.md#integration-tests-1).
- Before each release: `pnpm audit --prod`, plus a short manual check of the public routes and the
  rate limits against the test environment.
