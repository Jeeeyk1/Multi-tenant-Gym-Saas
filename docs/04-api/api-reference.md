# API Reference

This document is the canonical reference for all HTTP and WebSocket endpoints.

Frontend and mobile agents **must read this file** before building any feature that touches the API.

---

## Base URL

```
http://localhost:9001/api        ← development
https://<domain>/api             ← production
```

---

## Authentication

### Token types

| Type | Issued by | Used for |
|------|-----------|----------|
| Gym JWT | `POST /auth/gym/login` | All gym-scoped operations (staff and members) |
| Org JWT | `POST /auth/org/login` | Org-level operations (owner dashboard) |
| Admin JWT | `POST /auth/admin/mfa/verify` or `/enable` | `/admin/*` routes only (admin console) |

Gym and org tokens carry `aud: "app"`; admin tokens are signed with a separate secret and carry `aud: "admin"`.
Every token also carries `iss`. An admin token is refused on gym and org routes (401), and a gym or org token
is refused on `/admin/*` (401). An admin token is also refused (401) as soon as that admin is removed or
deactivated, or their password, email or authenticator changes; they sign in again. A gym token is refused on
`/gyms/:gymId/...` routes with `401 SESSION_ENDED` as soon as the access it was issued for is gone: the staff
member is deactivated or loses their last role, a member-only token's membership is removed, suspended or deleted,
or the login is deactivated. The refresh fails too, so the app signs out.

### Sending the token

All protected endpoints require:
```
Authorization: Bearer <token>
```

### Token payload

**Gym JWT** (most common):
```json
{
  "sub": "<userId>",
  "type": "gym",
  "gymId": "<gymId>",
  "gymCode": "DEVGYM",
  "roles": ["STAFF"],
  "permissions": ["members.view", "members.details", "announcements.manage", "..."]
}
```
Roles are `OWNER`, `STAFF` and `TRAINER`. A user who is also a member of the gym also gets `MEMBER` and the member
permissions (`checkins.self`, `announcements.view`, `leaderboard.submit.self`). See `docs/02-domains/staff-and-rbac.md`.

**Org JWT**:
```json
{
  "sub": "<userId>",
  "type": "org",
  "organizationId": "<orgId>",
  "orgRole": "OWNER"
}
```
The org token has no slug. `GET /organizations/me` returns the token's own organization
(`{ "id", "name", "slug", "status", "createdAt", "_count": { "gyms" } }`); any other token gets `404 ORG_NOT_FOUND`.
`GET /organizations/:slug` returns the same for one's own slug and 404 for any other.

### Refresh flow

Access tokens expire (default 15 min). Use the refresh token to get a new pair silently.

---

## Error response shape

All errors follow this shape:
```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "code": "PERMISSION_DENIED",
  "message": "You do not have permission to perform this action"
}
```

`code` is the machine-readable error identifier — use it in frontend error handling, not `message`.

A path id that is not a UUID answers `400 INVALID_ID`.

An expired membership is read-only (core-flows §13): every member write (workouts, routines, meals, weigh-ins, chat
posts, reactions and joins, PRs, badge equipping, member AI; REST and socket) answers
`403 MEMBERSHIP_NOT_ACTIVE` while the caller's membership isn't ACTIVE.

Some errors also carry `details`, structured data for the client to write its own copy from (only present when set).
For example the member AI limit errors send `"details": { "resetsAt": "2026-12-31T16:00:00.000Z" }`, which the app
formats as a local date.

---

## Safe retries (Idempotency-Key)

Requests that log a meal, call the AI, or run an assistant action accept an optional `Idempotency-Key` header
(8–128 letters, digits, `-` or `_`):

- `POST .../food-logs`, `.../ai/analyse-meal`, `.../ai/meal-suggestion`, `.../ai/workout-suggestion`,
  `.../ai/workout-exercise-swap`, `.../ai/coach/messages`
- `POST /gyms/:gymId/insights/query` and `.../insights/actions/:actionId/confirm`

A retry with the same key, by the same user on the same path, gets the first response replayed (same status and
body) for 24 hours instead of running again, so a request that timed out on the phone but finished on the server is
never done twice. A retry while the first request is still running gets `409 IDEMPOTENCY_REQUEST_IN_PROGRESS`.
A request that failed frees its key, so a retry runs again. A malformed key is `422 IDEMPOTENCY_KEY_INVALID`.
Without the header the request behaves as before. The mobile app sends one key per member action
(`apps/mobile/src/lib/idempotency.ts`).

## Endpoints

---

### Auth

#### POST /auth/resolve-code
Resolve whether a code is an org slug or a gym code. Used on the login entry screen.

**Public — no auth required.**

Request:
```json
{ "code": "devgym" }
```

Response `200`:
```json
{
  "type": "gym",
  "gymId": "<id>",
  "gymName": "Dev Gym",
  "logoUrl": null
}
```
or
```json
{
  "type": "org",
  "organizationId": "<id>",
  "organizationName": "Dev Organization"
}
```

---

#### POST /auth/gym/login
Log in as a gym user (staff or member).

**Public — no auth required.**

Request:
```json
{
  "gymCode": "DEVGYM",
  "email": "manager@devgym.com",
  "password": "Password123!"
}
```

Response `200`:
```json
{
  "accessToken": "<jwt>",
  "refreshToken": "<jwt>",
  "user": {
    "id": "<userId>",
    "email": "manager@devgym.com",
    "fullName": "Dev Manager"
  }
}
```

Errors:
- `401 INVALID_CREDENTIALS` — wrong email or password
- `403 MEMBERSHIP_SUSPENDED` — right password, but the person's only access to this gym is a suspended membership
  (staff whose own membership is suspended still sign in, as staff)

---

#### POST /auth/org/login
Log in as an org owner.

**Public — no auth required.**

Request:
```json
{
  "organizationId": "<orgId>",
  "email": "owner@example.com",
  "password": "Password123!"
}
```

Response `200`: same shape as gym login.

---

#### POST /auth/refresh
Rotate the refresh token. Returns a new access + refresh token pair.

Request:
```json
{ "refreshToken": "<token>" }
```

Response `200`:
```json
{
  "accessToken": "<new-jwt>",
  "refreshToken": "<new-jwt>"
}
```

Each refresh token works once. The response carries a new one; store it and drop the old one. Refresh re-checks
access, so a deactivated staff member or a suspended or removed member gets `401`.

Errors:
- `401 TOKEN_INVALID` — unknown, expired, already used or revoked. Sending a token that was already rotated, more
  than 30 seconds after it was rotated, also signs that user out on every device.
- `401 TOKEN_SUPERSEDED` — the token was rotated less than 30 seconds ago, usually by a parallel request of the same
  client. Nothing is revoked; retry with the newer token if the client has it, otherwise treat it as signed out.

---

#### POST /auth/logout
Revoke the refresh token and close the person's chat sockets at that gym. `pushToken` (optional, 1–512 characters)
is the device's push token: it is deleted if it belongs to the refresh token's user, so a signed-out phone gets no
more pushes. Idempotent: an unknown or already revoked refresh token is not an error.

**Public — no auth required** (the refresh token identifies the session).

Request:
```json
{ "refreshToken": "<token>", "pushToken": "ExponentPushToken[...]" }
```

Response `204` (no body).

Ending a person's access at a gym (suspension, removal, staff deactivation or losing the last role) also deletes
their push tokens registered at that gym, and any older token registered without a gym.

---

#### POST /auth/activate
Set password and activate a new account (used from the invitation email link).

**Public — no auth required.**

Request:
```json
{
  "token": "<activation-token-from-email>",
  "password": "NewPassword123!"
}
```

Response `200`: where a web user signs in next. Gym staff and gym owners get their gym code; organisation owners
with no gym get their organisation slug; member invites get `null` (members use the app).
```json
{ "signIn": { "type": "gym", "code": "IRONGYM" } }
```

---

#### POST /auth/staff-invite/preview
What the staff invitation page shows before accepting (the link is `WEB_URL/staff-invite/accept?token=…`).

**Public**, rate limited per IP (10 a minute). An `Authorization` header is optional: when sent it must be a valid
session for the invited account (see accept).

Request: `{ "token": "<64 hex characters from the email>" }`

Response `200`:
```json
{
  "gymName": "Iron Gym",
  "email": "sam@example.com",
  "fullName": "Sam Santos",
  "role": "TRAINER",
  "expiresAt": "2026-12-18T06:00:00.000Z",
  "passwordRequired": false
}
```
`fullName` is what the inviter typed. `passwordRequired` is true when the email has no account yet, or one that
never set a password.

Errors: same as accept, except the accept-only ones.

---

#### POST /auth/staff-invite/accept
Accept a staff invitation: the invited account becomes staff at the gym with the invited role, in one
transaction. The link works once.

**Public**, rate limited per IP (10 a minute). With an `Authorization` header, the session must belong to the
invited account.

Request:
```json
{ "token": "<64 hex characters from the email>", "password": "only-when-passwordRequired" }
```
`password` (8–72 characters) is required only when `passwordRequired` is true and is ignored otherwise: an
existing password is never changed from an invitation. A new account is created from the typed name and phone.

Response `200`:
```json
{ "gymName": "Iron Gym", "signIn": { "type": "gym", "code": "IRONGYM" } }
```

Errors: `404 STAFF_INVITE_INVALID` (unknown, cancelled or replaced link) · `409 STAFF_INVITE_EXPIRED` ·
`409 STAFF_INVITE_USED` · `403 SIGNED_IN_AS_DIFFERENT_USER` · `401 SESSION_INVALID` (an expired or invalid
`Authorization` header: refresh or sign out first) · `403 ACCOUNT_INACTIVE` · `422 PASSWORD_REQUIRED` ·
`409 STAFF_INACTIVE` (their staff access at this gym was turned off) · `409 ACCOUNT_CHANGED` (the account changed
while accepting; try again).

---

#### Admin sign-in (password, then authenticator code)

System admins sign in in two steps. The password step returns a short-lived `mfaToken` (5 minutes, accepted only
by the three MFA routes below), never an admin token. Every admin must use an authenticator app (TOTP, 6 digits,
30 seconds). All four routes are public, rate limited per IP, and count failures toward the per-account lockout:
a correct password alone doesn't clear the count, a completed sign-in does.

##### POST /auth/admin/login

Request: `{ "email": "admin@example.com", "password": "…" }`

Response `200`, enrolled admin: `{ "mfaRequired": true, "mfaToken": "<jwt>" }`
Response `200`, first sign-in: `{ "mfaSetupRequired": true, "mfaToken": "<jwt>" }`

Errors: `401 INVALID_CREDENTIALS`, `429` while locked.

The sign-in 429s carry a code:
- `LOGIN_LOCKED`: too many failures; wait about 15 minutes.
- `LOGIN_RATE_LIMITED`: more than 30 attempts for the account in a minute.
- No code: the per-IP route throttle, 10 a minute.

The codes are the same on the gym, org and admin sign-ins.

##### POST /auth/admin/mfa/setup

Request: `{ "mfaToken": "<jwt>" }`

Response `200`: a new secret, stored encrypted as pending until `enable` succeeds. Calling it again replaces it.
```json
{
  "secret": "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
  "otpauthUrl": "otpauth://totp/VerSolutions:admin%40example.com?issuer=VerSolutions&secret=…&algorithm=SHA1&digits=6&period=30",
  "qrCodeDataUrl": "data:image/png;base64,…"
}
```

Errors: `401 MFA_TOKEN_INVALID` (expired: sign in again), `409 MFA_ALREADY_ENABLED`.

##### POST /auth/admin/mfa/enable

Request: `{ "mfaToken": "<jwt>", "code": "123456" }`

Response `200`: the admin token, and 10 single-use backup codes shown only this once (stored as hashes).
```json
{ "accessToken": "<admin jwt>", "backupCodes": ["k7mq-2xzr-p9tf", "…"] }
```

Errors: `401 MFA_CODE_INVALID`, `401 MFA_TOKEN_INVALID`, `409 MFA_SETUP_REQUIRED` (call setup first),
`409 MFA_ALREADY_ENABLED`, `429` while locked.

##### POST /auth/admin/mfa/verify

Request: `{ "mfaToken": "<jwt>", "code": "123456" }` or `{ "mfaToken": "<jwt>", "backupCode": "k7mq-2xzr-p9tf" }`

Response `200`: `{ "accessToken": "<admin jwt>" }` (1 hour, no refresh token).

A code is accepted once: the same code, or an older one, is refused after it was used. The previous and next
30-second codes are accepted for clock drift. A backup code works once.

Errors: `401 MFA_CODE_INVALID`, `401 MFA_TOKEN_INVALID`, `409 MFA_SETUP_REQUIRED`, `422 MFA_CODE_REQUIRED`
(send exactly one of `code` and `backupCode`), `429` while locked.

##### POST /auth/admin/logout

Signed-in system admins (admin token). No body. Response `204`.

Ends the admin's session on the server: raises their `session_version`, so this token, and any other admin token
issued at the same sign-in version (another browser), is refused (`401`) from the next request. The admin console
calls it on sign-out before clearing its cookies. `401` without a valid admin token.

---

### Gyms

#### GET /gyms/:code
Resolve a gym by its short code (e.g. `DEVGYM`) for the branded login page.

**Public — no auth required.** Throttled per IP (30 a minute, `429` over it), like `POST /auth/resolve-code`.

Response `200`: the name and branding only, never the gym's id, status, timezone or location.
```json
{
  "name": "Dev Gym",
  "code": "DEVGYM",
  "logoUrl": null,
  "primaryColor": "#000000",
  "secondaryColor": "#ffffff"
}
```
`404 GYM_NOT_FOUND` for an unknown code.

---

#### GET /gyms/:id
Gym detail including profile.

**Requires auth.**

Response `200`:
```json
{
  "id": "<gymId>",
  "name": "Dev Gym",
  "code": "DEVGYM",
  "address": "123 Dev Street",
  "timezone": "Asia/Manila",
  "is247": true,
  "profile": {
    "description": "...",
    "contactEmail": "admin@devgym.com",
    "logoUrl": null
  },
  "schedules": [
    { "dayOfWeek": 0, "isClosed": false, "openTime": "00:00", "closeTime": "23:59" }
  ]
}
```

---

#### PATCH /gyms/:gymId/profile
Update gym profile (branding, contact info, social links).

**Requires `gym.settings` permission.**

Request (all fields optional):
```json
{
  "description": "Your gym description",
  "logoUrl": "https://res.cloudinary.com/...",
  "primaryColor": "#6EE7B7",
  "secondaryColor": "#3B82F6",
  "contactEmail": "hello@yourgym.com",
  "contactPhone": "+63 912 345 6789",
  "facebookUrl": "https://facebook.com/yourgym",
  "instagramUrl": "https://instagram.com/yourgym"
}
```

Response `200`: updated gym profile fields.

---

#### POST /gyms/:gymId/profile/logo
Upload a gym logo image. Stores in Cloudinary and returns the CDN URL.

**Requires `gym.settings` permission.**

Request: `multipart/form-data` with field `file` (image/jpeg, image/png, image/svg+xml, image/webp). Max 5 MB.

Response `200`:
```json
{ "url": "https://res.cloudinary.com/gym-saas/image/upload/gym-saas/logos/gym-<id>-logo.jpg" }
```

Use the returned `url` as the `logoUrl` when calling `PATCH /gyms/:gymId/profile`.

**Storage is abstracted.** The current implementation uses Cloudinary. To switch to S3, change `StorageModule` provider from `CloudinaryAdapter` to `S3Adapter` — no other files change.

---

#### PATCH /gyms/:gymId/schedules
Update weekly schedule.

**Requires `gym.manage` permission.**

Request:
```json
{
  "schedules": [
    { "dayOfWeek": 0, "isClosed": false, "openTime": "06:00", "closeTime": "22:00" },
    { "dayOfWeek": 6, "isClosed": true }
  ]
}
```

Times are 24-hour `HH:MM` in the gym's timezone, the same format `GET /gyms/:gymId/detail` returns. Another format
answers `400 VALIDATION_FAILED`; an open day whose `closeTime` isn't after its `openTime` answers
`422 INVALID_SCHEDULE_TIMES` (24-hour gyms use `is247`).

Response `200`: updated schedule array.

---

### Staff

#### GET /gyms/:gymId/staff
The gym's staff records, then its open invitations (people who haven't accepted yet).

**Requires `staff.view` or `staff.manage` permission.**

Response `200`:
```json
[
  {
    "kind": "STAFF",
    "id": "<gymStaffId>",
    "isActive": true,
    "joinedAt": "…",
    "user": { "id": "<userId>", "email": "...", "fullName": "...", "phone": null },
    "roles": [{ "id": "…", "assignedAt": "…", "role": { "id": "…", "name": "STAFF" } }],
    "activationPending": false
  },
  {
    "kind": "INVITATION",
    "id": "<invitationId>",
    "email": "sam@example.com",
    "fullName": "Sam Santos",
    "phone": null,
    "role": "TRAINER",
    "expiresAt": "…",
    "createdAt": "…",
    "expired": false
  }
]
```
An invitation entry holds only what the inviter typed, never details stored on an account. `expired: true` once
the link has run out (resend it). `activationPending` is true for a staff record created before invitations needed
accepting (migration 0075) whose person never set a password.

---

#### POST /gyms/:gymId/staff
Invite someone to the team. Creates a pending invitation and emails the link; nobody becomes staff until they
accept (`POST /auth/staff-invite/accept`).

**Requires `staff.manage` permission.**

Request:
```json
{
  "email": "newstaff@example.com",
  "fullName": "New Staff",
  "phone": "+63…",
  "role": "STAFF"
}
```
`role` (`OWNER`, `STAFF` or `TRAINER`) is optional and given when they accept. Only an owner can invite an owner
(`403 OWNER_ROLE_PROTECTED`).

Response `201`, the same whether or not the email already has a FitOps account:
```json
{
  "invitationId": "<invitationId>",
  "status": "PENDING",
  "expiresAt": "2026-12-18T06:00:00.000Z",
  "emailSent": true
}
```

`emailSent: false` means the email provider refused the message; the invitation exists and can be resent. The
token is never in the response.

Errors: `409 STAFF_ALREADY_EXISTS` (already on this gym's team) · `409 STAFF_INVITE_PENDING` (an open invitation
for this email; resend it instead).

---

#### POST /gyms/:gymId/staff/invitations/:invitationId/resend
Email an open invitation again with a new link and a new 7 days (also for an expired one). The earlier link stops
working.

**Requires `staff.manage` permission.** Only an owner can resend an owner invitation.

Response `200`:
```json
{ "email": "sam@example.com", "expiresAt": "…", "emailSent": true }
```

Errors: `404 STAFF_INVITE_NOT_FOUND` (not an open invitation of this gym).

---

#### DELETE /gyms/:gymId/staff/invitations/:invitationId
Cancel an open invitation. Its link stops working.

**Requires `staff.manage` permission.** Only an owner can cancel an owner invitation.

Response `204`. Errors: `404 STAFF_INVITE_NOT_FOUND`.

---

#### POST /gyms/:gymId/staff/:staffId/resend-invite
For staff records created before invitations needed accepting (migration 0075): email a fresh activation link to
a staff member who hasn't set a password. Earlier links stop working.

**Requires `staff.manage` permission.** Only an owner can resend to an owner.

Response `200`:
```json
{ "email": "new@gym.com", "emailSent": true }
```

Errors: `404` not in this gym · `409 ALREADY_ACTIVATED` · `409 STAFF_INACTIVE`.

---

#### DELETE /gyms/:gymId/staff/:staffId
Deactivate a staff member.

**Requires `staff.manage` permission.**

Response `200`:
```json
{ "ok": true }
```

---

#### POST /gyms/:gymId/staff/:staffId/roles
Assign a role to a staff member.

**Requires `staff.manage` permission.**

Request:
```json
{ "roleId": "<roleId>" }
```

Response `200`:
```json
{ "ok": true }
```

---

#### DELETE /gyms/:gymId/staff/:staffId/roles/:roleId
Remove a role from a staff member.

**Requires `staff.manage` permission.**

Response `200`:
```json
{ "ok": true }
```

---

#### GET /gyms/:gymId/role-settings
The owner's per-gym switches for what Staff and Trainers may do. **Requires `gym.settings`** (Owner).

Response `200`:
```json
[
  {
    "key": "STAFF_MANAGES_LEADERBOARD",
    "role": "STAFF",
    "permission": "leaderboard.manage",
    "label": "Staff can manage the leaderboard",
    "description": "Choose the leaderboard lifts and set the bronze, silver and gold lift ladders.",
    "enabled": true,
    "enabledByDefault": true
  }
]
```

#### PUT /gyms/:gymId/role-settings/:key
`{ "enabled": false }` → `204`. Unknown key → `404 ROLE_SETTING_NOT_FOUND`. Applies to each staff member at their
next token refresh (within the access-token lifetime, 15 minutes by default). Setting the current value is a no-op.

---

### Membership Plans

#### GET /gyms/:gymId/plans
List all membership plans for the gym.

**Requires auth.**

Response `200`:
```json
[
  {
    "id": "<planId>",
    "name": "Monthly Plan",
    "type": "MONTHLY",
    "price": "1500.00",
    "durationDays": 30,
    "isActive": true
  }
]
```

---

#### POST /gyms/:gymId/plans
Create a membership plan.

**Requires `plans.manage` permission.**

Request:
```json
{
  "name": "Monthly Plan",
  "type": "MONTHLY",
  "price": 1500.00,
  "durationDays": 30
}
```

Response `201`: created plan object.

---

#### PATCH /gyms/:gymId/plans/:id
Update a membership plan.

**Requires `plans.manage` permission.**

Request (all fields optional):
```json
{
  "name": "Updated Plan",
  "price": 1800.00,
  "isActive": false
}
```

Response `200`: updated plan object.

---

### Members

#### GET /gyms/:gymId/members
List members (paginated).

**Requires `members.view` permission.**

Query params:
- `page` (default 1)
- `limit` (default 20, max 100)
- `status` — `ACTIVE` | `EXPIRED` | `SUSPENDED` (deleted members are never listed). The status a membership has now,
  in the gym's timezone: a membership past its expiry date is `EXPIRED` here (in the rows and the filter) before the
  nightly expiry job writes it.
- `search` — case-insensitive. Matches the member's name. For callers with `members.details`, it also matches
  email and membership number. Trainers see names only, so they can only search by name.
- `expiringWithinDays` (1–60) — only `ACTIVE` members whose expiry date falls in the next N days, today included,
  in the gym's timezone (the same window as `members/expiring`), soonest first. Needs `members.details` (trainers
  get `403`, since filtering by expiry would reveal expiry dates).

Response `200`:
```json
{
  "data": [
    {
      "id": "<memberId>",
      "membershipNumber": "MBR-DEV001",
      "status": "ACTIVE",
      "expiryDate": "2026-05-20",
      "user": { "id": "...", "email": "...", "fullName": "..." },
      "membershipPlan": { "id": "...", "name": "Monthly Plan", "type": "MONTHLY" }
    }
  ],
  "meta": { "total": 42, "page": 1, "limit": 20, "totalPages": 3 }
}
```

`meta.total` counts every match, not just this page: for a count alone, ask for `limit=1`. Clients page or search
on the server; a `limit` over 100 is refused with `400`.

---

#### POST /gyms/:gymId/members
Register a new member.

**Requires `members.manage` permission.**

Request:
```json
{
  "email": "newmember@example.com",
  "fullName": "Jane Doe",
  "planId": "<planId>"
}
```

Response `201`:
```json
{
  "memberId": "<memberId>",
  "userId": "<userId>",
  "membershipNumber": "MBR-00042",
  "emailSent": true
}
```

An invitation email with the activation link is sent to the member. The token is never in the response.
`emailSent: false` means the email provider refused the message.

---

#### GET /gyms/:gymId/members/expiring?days=7
Active memberships ending within `days` (1–60, default 7, today included), counted in the gym's own timezone,
plus how many memberships are already expired. Used by the staff dashboard's renewal card.

**Requires `members.renew` permission.**

Response `200`:
```json
{
  "days": 7, "from": "2026-12-01", "to": "2026-12-07",
  "expiringSoon": 9, "expired": 3,
  "soonest": [{ "id": "<memberId>", "fullName": "Jo Lim", "membershipNumber": "MBR-00123", "expiryDate": "2026-12-01" }]
}
```
`soonest` lists up to 5, earliest first.

---

#### GET /gyms/:gymId/members/renewals-due?range=ALL&page=1&limit=25
The staff renewals work queue (web Renewals → Due). Dates are the gym's own calendar.

**Requires `members.details` permission** (expiry dates, plans and prices).

Query params:
- `range` — which memberships are due (default `ALL`):
  - `ALL` — `NEXT_14_DAYS` plus `EXPIRED`;
  - `NEXT_7_DAYS` — `ACTIVE`, ending today to 6 days from now (the same window and count as `members/expiring?days=7`);
  - `NEXT_14_DAYS` — `ACTIVE`, ending today to 13 days from now;
  - `EXPIRED` — `ACTIVE` or `EXPIRED`, whose expiry was 1 to 30 days ago (an `ACTIVE` one there is waiting for the
    nightly expiry job, and its row's `status` already says `EXPIRED`).
  - Suspended and deleted members are never listed. Any other value answers `400`.
- `page` (max 10,000), `limit` (default 25, max 100).

Sorted by expiry date, oldest first, so the expired ones come before the ones still to end.

Response `200`:
```json
{
  "range": "ALL",
  "today": "2026-12-22",
  "data": [{
    "id": "<memberId>", "membershipNumber": "MBR-00123", "status": "EXPIRED", "expiryDate": "2026-12-17",
    "user": { "id": "<userId>", "fullName": "Jo Lim" },
    "membershipPlan": { "id": "<planId>", "name": "Monthly", "type": "MONTHLY", "price": "1500", "durationDays": 30 },
    "lastCheckInAt": "2026-12-15T10:02:00.000Z"
  }],
  "meta": { "total": 12, "page": 1, "limit": 25, "totalPages": 1 }
}
```
`lastCheckInAt` is `null` for a member who has never checked in. `membershipPlan` is `null` without a plan.

---

#### GET /gyms/:gymId/members/:id
Member detail.

**Requires `members.view` permission.**

Response `200`: full member object with user, plan, and renewal history.

---

#### PATCH /gyms/:gymId/members/:id/suspend
Suspend a member.

**Requires `members.manage` permission.**

Response `200`:
```json
{ "id": "...", "status": "SUSPENDED" }
```
Errors: `409 ALREADY_SUSPENDED`, `409 MEMBER_DELETED`, `409 MEMBER_STATUS_CHANGED` (the status changed while the
request ran; reload and try again).

---

#### PATCH /gyms/:gymId/members/:id/reactivate
Reactivate a suspended (or expired) member whose expiry date hasn't passed.

**Requires `members.manage` permission.**

Response `200`:
```json
{ "id": "...", "status": "ACTIVE" }
```
Errors: `409 ALREADY_ACTIVE`, `409 MEMBERSHIP_EXPIRED` (the expiry date has passed; renew instead, which also
makes the member active), `409 MEMBER_DELETED`, `409 MEMBER_STATUS_CHANGED` (the status changed while the request
ran).

---

#### DELETE /gyms/:gymId/members/:id
Remove a member. **Requires `members.delete` permission.** Handled like a member deleting their own account
(`POST …/members/me/delete-account`, below): personal, health, progress and chat data are deleted, renewals and
check-ins stay without a name, and the login is anonymised when the person has no other role. Their sessions at this
gym end straight away, and their photos are removed from storage after the response.

Response `200`: `{ "userDeleted": true }` (`false` when the login stays). Errors: `404 MEMBER_NOT_FOUND`,
`409 MEMBER_DELETED` (already deleted or removed).

---

#### GET /gyms/:gymId/members/:id/qr
Get a member's QR token (used for QR code generation on the client).

**Requires `members.view` permission.**

Response `200`:
```json
{ "qrCodeToken": "<token>" }
```

---

#### POST /gyms/:gymId/members/me/delete-account
The caller deletes their own member account. Body: `{ "password": "…" }`.
Personal, health and progress data is deleted, and so is their chat in this gym (unless they are staff here).
Renewals and check-ins stay, anonymised. A staff, owner or other-gym login stays (member side only). See
`docs/02-domains/member.md`.
Staff writes to a deleted or removed member (badges, PRs on their behalf, renew, suspend, reactivate) return
`409 MEMBER_DELETED`; reads still work.

Response `200`: `{ "loginDeleted": true }` (`false` when the login stays because the person is also staff).
Errors: `403 INVALID_PASSWORD`, `404 MEMBER_NOT_FOUND` (not a member here, or already deleted), `429 RATE_LIMITED`
(5 attempts per 15 minutes).

---

#### PATCH /gyms/:gymId/members/me/profile
Save the caller's fitness profile. Every field is optional so onboarding can save one step at a time.
`GET`/`PATCH /gyms/:gymId/members/:memberId/profile` are the same for the member's own id; they are **member-only**
(`MemberSelfGuard`), so staff and organisation tokens get `403 MEMBER_ACCESS_DENIED`. `GET /gyms/:gymId/members/me/profile` returns every field, including
`allergies` (default `[]`) and `allergyNote` (default `null`).

Request (all optional; weights in kg, height in cm — clients convert imperial input):
```json
{
  "age": 30, "heightCm": 180, "weightKg": 80, "targetWeightKg": 70,
  "sex": "MALE", "unitSystem": "METRIC",
  "fitnessGoal": "LOSE_WEIGHT", "activityLevel": "MODERATE", "daysPerWeek": 4,
  "experienceLevel": "BEGINNER", "preferredStyle": "WEIGHTS", "dietType": "NONE", "injuries": "",
  "allergies": ["PEANUTS", "SHELLFISH"], "allergyNote": "kiwi",
  "healthCaution": false, "healthDataConsent": true, "onboardingDone": true
}
```

| Field | Values / bounds |
|---|---|
| `age` | 13–100 |
| `heightCm` | 120–230 |
| `weightKg`, `targetWeightKg` | 30–300, max 2 decimals |
| `sex` | `MALE` \| `FEMALE` \| `UNSPECIFIED` (calorie formula only) |
| `unitSystem` | `METRIC` \| `IMPERIAL` (display preference only) |
| `activityLevel` | `SEDENTARY` \| `LIGHT` \| `MODERATE` \| `VERY_ACTIVE` \| `ATHLETE` |
| `healthCaution` | `true` when the member reports pregnancy or a medical condition |
| `healthDataConsent` | `true` records consent (first time only); `false` withdraws it |
| `allergies` | Unique values from `PEANUTS`, `TREE_NUTS`, `DAIRY`, `EGGS`, `FISH`, `SHELLFISH`, `SOY`, `GLUTEN`, `SESAME`. Replaces the list; `[]` clears it |
| `allergyNote` | Up to 200 characters, trimmed to one line; `null` or blank clears it |

Allergies are sent to meal plans and the coach whenever they're set, with or without health data consent
(`docs/05-ai/coach-chat.md` → Allergies).

---

### Fitness plan

Deterministic daily targets (no AI). All routes are `/gyms/:gymId/members/:memberId/fitness-plan…`
and are **member-only** (`MemberSelfGuard`): plans are derived from health data, so staff get `403`.
Withdrawing consent deletes the member's saved plans.

#### GET …/fitness-plan/options
Maintenance targets and each pace option, calculated from the stored profile. Saves nothing.

Response `200`:
```json
{
  "calculatorVersion": 1,
  "direction": "LOSS",
  "bmrKcal": 1780,
  "tdeeKcal": 2759,
  "maintenance": { "kcal": 2760, "proteinG": 128, "carbsG": 389, "fatG": 77, "waterMl": 2800 },
  "options": [
    {
      "pace": "BALANCED",
      "available": true,
      "unavailableReason": null,
      "weeklyRateKg": -0.5,
      "targets": { "kcal": 2210, "proteinG": 144, "carbsG": 271, "fatG": 61, "waterMl": 2800 },
      "weeksToGoal": 20,
      "targetDate": "2027-04-12"
    }
  ],
  "recommendedPace": "BALANCED",
  "adviseProfessional": false
}
```
`options` has STEADY, BALANCED and FAST in that order (empty when `direction` is `MAINTAIN`).
`unavailableReason`: `UNDER_18` | `HEALTH_CAUTION` | `SAFE_LIMIT_REACHED`.

Errors (`422`): `HEALTH_DATA_CONSENT_REQUIRED`, `PROFILE_INCOMPLETE` (message lists the missing
fields), `PROFILE_OUT_OF_RANGE`, `TARGET_WEIGHT_REQUIRED` (weight loss needs a target),
`TARGET_CONFLICTS_WITH_GOAL`, `LOSS_NOT_RECOMMENDED`, `TARGET_BELOW_HEALTHY_RANGE`.

#### POST …/fitness-plan
Recalculate on the server and save the plan for a pace as the active plan.

Request: `{ "pace": "BALANCED" }` — omit `pace` to take the recommended one; it must be omitted
for a maintenance plan.

Response `201`: the saved plan (`targetKcal`, `proteinG`, `carbsG`, `fatG`, `waterMl`,
`weeklyRateKg`, `targetDate`, inputs used) plus `adviseProfessional`.

Errors (`422`): the options errors above, plus `PACE_NOT_APPLICABLE`, `PACE_UNAVAILABLE`, `NO_SAFE_PACE`.

#### GET …/fitness-plan
`{ "plan": <saved plan> }` for the active (most recent) plan, or `{ "plan": null }`.

#### GET …/fitness-plan/daily-nutrition?date=YYYY-MM-DD
Food eaten on one day (gym timezone; defaults to today) against the plan that was active that day.

Response `200`:
```json
{
  "date": "2026-11-23",
  "entries": 1,
  "eaten": { "kcal": 450, "proteinG": 20, "carbsG": 60, "fatG": 12 },
  "targets": { "kcal": 1930, "proteinG": 144, "carbsG": 217, "fatG": 54, "waterMl": 2800 },
  "remaining": { "kcal": 1480, "proteinG": 124, "carbsG": 157, "fatG": 42 }
}
```
`targets` and `remaining` are `null` when there is no saved plan.

#### POST …/fitness-plan/weigh-ins
Log the member's weight (member-only). Body: `{ "weightKg": 77.6 }` (30–300).
Updates the profile weight in the same transaction, then:
- `goalReached: true` when the active plan's goal weight is reached, within 0.5 kg. The plan is left as is.
- Otherwise, if weight moved **≥ 2 kg** since the active plan, the plan is recalculated at the same pace
  (or the recommended one if that pace is no longer allowed) and `planUpdated: true`.

Response `201`: `{ "weightKg", "loggedAt", "goalReached", "planUpdated", "plan" }`.

#### GET /gyms/:gymId/members/:memberId/weight-logs
Weight history, newest first. `POST` logs a weight (`{ "weightKg", "notes"? }`). Both are **member-only**
(`MemberSelfGuard`): staff and organisation tokens get `403 MEMBER_ACCESS_DENIED`.

#### GET /gyms/:gymId/members/:memberId/ai/usage
Member AI used and left this calendar month (gym timezone).

The member AI and nutrition routes (`…/ai/*`, `…/ai/coach/*` and `…/food-logs`) are **member-only**
(`MemberSelfGuard`): staff and organisation tokens get `403 MEMBER_ACCESS_DENIED`.

Response `200`:
```json
{
  "resetsAt": "2026-11-30T16:00:00.000Z",
  "features": [
    { "feature": "workout_suggestion", "used": 1, "limit": 4, "remaining": 3 },
    { "feature": "workout_exercise_swap", "used": 0, "limit": 30, "remaining": 30 },
    { "feature": "exercise_instructions", "used": 0, "limit": 60, "remaining": 60 },
    { "feature": "meal_suggestion", "used": 0, "limit": 30, "remaining": 30 },
    { "feature": "analyse_meal_photo", "used": 0, "limit": 20, "remaining": 20 },
    { "feature": "analyse_meal_text", "used": 0, "limit": 60, "remaining": 60 },
    { "feature": "coach_chat", "used": 4, "limit": 100, "remaining": 96 }
  ]
}
```
Every member AI route returns `403 MEMBERSHIP_NOT_ACTIVE` when the membership isn't ACTIVE (e.g. EXPIRED), and
`429 MEMBER_AI_LIMIT_REACHED` once that feature's monthly limit is used up (`details.resetsAt` is when it resets).
A single-meal `ai/meal-suggestion` without explicit targets aims at what is left of today's plan,
bounded between 200 kcal and 40% of the day.

`POST …/ai/meal-suggestion` and `POST …/ai/workout-suggestion` return `{ "suggestion": "<JSON string>",
"healthDataUsed": true }`. Without health data consent they still work, but age, weight, height, target weight and
injuries aren't sent and the meal plan doesn't use the saved plan's targets; `healthDataUsed` is then `false`.
Exercise swaps leave out injuries the same way.

#### AI coach chat — `/gyms/:gymId/members/:memberId/ai/coach/…`
The member chats with the AI coach about training, nutrition, recovery and their own progress
(`docs/05-ai/coach-chat.md`). **The member themself only** (`MemberSelfGuard`): staff, trainers and org tokens get
`403 MEMBER_ACCESS_DENIED`, the same rule as the fitness plan. A chat is always looked up with the member and gym, so
another member's chat id returns `404 COACH_CONVERSATION_NOT_FOUND`. Chats are deleted 90 days after their last
message, and with the account.

Objects: a conversation is `{ id, title, createdAt, lastMessageAt }`; a message is
`{ id, role: "USER" | "ASSISTANT", content, createdAt }`. Lists page with `?limit=` (1–50, default 20) and
`?before=<nextCursor>`; each page returns `nextCursor` (null on the last page). A tampered cursor is
`422 INVALID_CURSOR`.

##### POST …/ai/coach/messages
Send a message. Body: `{ "message": "1–1000 chars, trimmed", "conversationId"?: "<uuid>" }`. Without
`conversationId` a new chat starts, titled with the first message (one line, at most 60 characters). The coach
reads the last 10 messages of the chat and the member's own context, loaded on the server.

Response `200`:
```json
{
  "conversation": { "id": "…", "title": "What should I eat after training?", "createdAt": "…", "lastMessageAt": "…" },
  "messages": [
    { "id": "…", "role": "USER", "content": "What should I eat after training?", "createdAt": "…" },
    { "id": "…", "role": "ASSISTANT", "content": "Aim for protein and carbs within a couple of hours…", "createdAt": "…" }
  ]
}
```
Nothing is saved when the call fails, so the app can send the same text again. Errors:
- `404 COACH_CONVERSATION_NOT_FOUND` — not this member's chat, or deleted (also while the coach was answering).
- `429 RATE_LIMITED` — more than 10 messages in a minute.
- `403 MEMBERSHIP_NOT_ACTIVE` — the membership is EXPIRED (or otherwise not ACTIVE); nothing is counted.
- `429 MEMBER_AI_LIMIT_REACHED` — this month's 100 messages are used; `details.resetsAt` is when they reset.
- `429 GYM_AI_ALLOWANCE_EXCEEDED` — the gym's monthly members' AI pool (by plan) is used up; `details.resetsAt` is when
  it comes back (absent when the gym has no plan).
- `502 AI_COACH_UNAVAILABLE` — the provider failed or took longer than 30 s (not counted). `502 AI_BAD_RESPONSE` —
  an empty reply (counted).

##### GET …/ai/coach/conversations
The member's chats, most recent message first: `{ items: Conversation[], nextCursor }`.

##### GET …/ai/coach/conversations/:conversationId
`{ conversation, items: Message[], nextCursor }`. `items` is one page, oldest first; `nextCursor` loads older
messages.

##### PATCH …/ai/coach/conversations/:conversationId · DELETE …/ai/coach/conversations/:conversationId
Rename with `{ "title": "1–60 chars" }` (inner spaces collapsed; returns the conversation), or delete the chat and
its messages (`204`).

#### GET /gyms/:gymId/members/:memberId/food-logs?limit=20&date=YYYY-MM-DD
Most recent food logs. `limit` is 1–100 (default 20). `date` limits the list to that day in the
gym's timezone.

#### POST /gyms/:gymId/members/:memberId/food-logs
Log a meal: `{ description, calories?, proteinG?, carbsG?, fatG?, date? }`. Without `date` (or with today's) it is
logged now. `date` (YYYY-MM-DD, gym timezone) adds it to an earlier day, placed at midday; it must be today or one of
the 30 days before (`422 FOOD_LOG_DATE_OUT_OF_RANGE`, also for future dates).

#### PATCH /gyms/:gymId/members/:memberId/food-logs/:logId · DELETE …/food-logs/:logId
Edit (any of `description`, `calories`, `proteinG`, `carbsG`, `fatG`) or delete (`204`) a meal. Only meals eaten today
or in the 30 days before can change (`422 FOOD_LOG_TOO_OLD`); the day a meal belongs to can't be changed.
`404 FOOD_LOG_NOT_FOUND` for another member's meal or one already deleted. Member-only, like the other member AI
routes. `description` is trimmed and can't be blank; omit it to leave it unchanged. Meals are listed by `loggedAt`,
then by entry order (meals added to the same earlier day share midday).

---

#### GET /gyms/:gymId/members/:memberId/fitness-plan/nutrition-calendar?month=YYYY-MM
Member only. Each day of a month (gym timezone) the member logged meals, against the targets of the plan active that
day: `{ month, today, days: [{ date, entries, estimatedEntries, kcal, proteinG, targetKcal, targetProteinG, calorieHit,
proteinHit, status }] }`. A day hits calories within ±10% of the target and protein at 90% or more
(`fitness-plan/domain/nutrition-targets.ts`, meant for the C12 nutrition badges too). `status` is `ON_TARGET` (both),
`ALMOST` (one), `OFF_TARGET`, `NO_TARGET` (no plan that day) or `INCOMPLETE` (meals logged, none with a calorie
estimate) — `NutritionDayStatus`. `kcal` only counts meals with an estimate. Days without meals are left out.
`month` must be YYYY-MM (years 1000–9999).

### Check-ins

#### POST /gyms/:gymId/checkins
Check in a member.

**Requires `checkins.manage` permission.**

Request:
```json
{
  "method": "MANUAL_STAFF",
  "memberId": "<memberId>"
}
```

`method` values: `MANUAL_STAFF` | `QR_STAFF_SCAN` | `QR_SELF_SCAN` | `APP_SELF_CHECKIN`

For `QR_STAFF_SCAN` and `QR_SELF_SCAN`, send `qrCodeToken` instead of `memberId`: the member's QR token for a staff
scan, the gym's check-in QR token for a self scan. A self scan with no token answers `403 MISSING_QR_TOKEN`, and one
with a token that is not this gym's `403 INVALID_QR_TOKEN`.

Response `201`:
```json
{
  "id": "<checkInId>",
  "memberId": "<memberId>",
  "checkedInAt": "2026-04-20T10:00:00Z",
  "method": "MANUAL_STAFF",
  "isOutOfHours": false
}
```

Errors:
- `409 ALREADY_CHECKED_IN`
- `403 MEMBERSHIP_EXPIRED`
- `403 MEMBERSHIP_SUSPENDED`
- `403 GYM_CLOSED`

---

#### PATCH /gyms/:gymId/checkins/:id/checkout
Check out a member. Staff need `checkins.manage`; a member may check out their own active check-in (the mobile
Check In screen's "Hold to check out").

Response `200`:
```json
{ "id": "...", "checkedOutAt": "2026-04-20T14:00:00Z" }
```

---

#### GET /gyms/:gymId/checkins/active
List members currently in the gym (no checkout yet).

**Requires `checkins.view` permission.**

Response `200`: array of active check-in objects.

---

#### GET /gyms/:gymId/checkins/me/streak
The caller's check-in streak: consecutive days with a check-in, counted in the gym's timezone and ending today or
yesterday. Same rule as the streak badges, so Home and badge progress agree.

**Requires `checkins.self` permission.**

Response `200`:
```json
{ "streak": 12 }
```

---

#### GET /gyms/:gymId/checkins
Check-in history (paginated).

**Requires `checkins.view` permission.**

Query params:
- `page`, `limit` (default 20, max 100)
- `search` — member name. Also matches the membership number for callers with `members.details`.
- `days` — only check-ins from the last N days of the gym's local calendar, today included (`1` = today, max 366).
  Omit for all time.
- `memberId` — only this member's check-ins (member detail's recent visits). A member of another gym matches
  nothing (`200`, empty). A malformed id answers `400`.

Response `200`: paginated check-in history.

---

### Workout sessions

#### GET /gyms/:gymId/workout-sessions/summary
All-time totals for the caller's own sessions (Train's "All Time" card). The session list is paged, so clients
must not sum it themselves.

**Members only** (gym token with a member record in this gym).

Response `200`:
```json
{ "totalSessions": 54, "totalMinutes": 2810, "mostTrainedType": "Strength" }
```
`mostTrainedType` is `null` when there are no sessions.

#### POST /gyms/:gymId/workout-sessions
Saves a finished workout. Members only. Timer-only sessions (cardio, yoga) send just the first fields; a logged
workout also sends its exercises in the order they were done. The session and its sets are saved together.
```json
{
  "workoutType": "Strength",
  "startedAt": "2026-11-30T09:00:00Z",
  "endedAt": "2026-11-30T10:05:00Z",
  "durationMinutes": 65,
  "routineId": "…",
  "clientSessionId": "…",
  "exercises": [
    { "exerciseId": "…", "sets": [{ "reps": 12, "weightKg": 10 }, { "reps": 10, "weightKg": 12.5 }] },
    { "exerciseId": "…", "sets": [{ "durationSeconds": 60 }] }
  ]
}
```
Each set has `reps` (1–1000) **or** `durationSeconds` (1–36000), and optional `weightKg` (0–1000, 2 decimals). Up to
30 exercises and 20 sets each; exercises with an empty `sets` list are dropped.
`clientSessionId` (optional UUID) makes the save safe to retry: the app picks it when the workout starts, and a
second save with the same id returns the session already saved (no duplicate, badges not re-counted). `exerciseId` is an `exercise_library` id;
`routineId` (optional) must be one of the caller's routines.
Errors: `422 INVALID_SET`, `422 UNKNOWN_EXERCISE`, `404 ROUTINE_NOT_FOUND`, `403 INVALID_DURATION`,
`422 WORKOUT_IN_FUTURE` (ends more than a few minutes after now), `422 WORKOUT_TOO_OLD` (started more than 30 days
ago), `429 RATE_LIMITED` (more than 10 workouts an hour or 30 a day; a retried save with the same `clientSessionId`
doesn't count). `workoutType` is at most 50 characters, `notes` 2000, `caloriesBurned` 1–10000.
Response `201`: the session (`id`, `workoutType`, times, `durationMinutes`, `routineId`, …) plus `progress`: one
entry per exercise, `{ exerciseId, result, kind, previousValue, currentValue }`, comparing it with the member's
previous session of that exercise (progressive overload):
- `result`: `BASELINE` (first time), `IMPROVED` or `NOT_IMPROVED` (`OverloadResult`).
- `kind`: `WEIGHT` (heaviest weight up with at least as many reps, kg), `VOLUME` (weight × reps, kg), `REPS`
  (bodyweight, total reps) or `DURATION` (timed, total seconds) (`OverloadKind`); null for `BASELINE`.
Switching an exercise between reps and time starts a new `BASELINE`. "Previous session" means the latest one
started before this session, so a workout saved late is compared with the one before it.
The rule is `workouts/domain/progressive-overload.ts`; its cases are in `progressive-overload.cases.json`.
`409 SESSION_SAVE_CONFLICT`: a retry raced another save and that save isn't visible yet; retry shortly.

#### GET /gyms/:gymId/workout-sessions/:sessionId
One of the caller's sessions with `routineName` (null when not started from a routine, or the routine was deleted)
and `exercises: [{ exercise, sets: [{ setNumber, reps, durationSeconds, weightKg }], progress }]`. `progress` is the
saved overload result (see POST above), or null for sessions saved before progress tracking.
`exercise` is a library exercise (see below). `404 SESSION_NOT_FOUND` for anyone else's session.

#### GET /gyms/:gymId/workout-sessions/calendar?month=YYYY-MM
The caller's training days in a month (gym timezone), for the progress calendar:
`{ month, today, days: [{ date, sessions, minutes, improvedExercises, sessionList: [{ id, workoutType, startedAt,
localTime, durationMinutes }] }], deloadWeeks, overloadWeekStreak }`. `today` is the gym's date; `localTime` is HH:MM
in the gym's timezone; `deloadWeeks` are the Mondays of deload weeks overlapping the month. Days without a session are
left out. `improvedExercises` counts exercises that beat last time (progressive overload). `sessionList` is the day's
sessions, oldest first, so the app can list a day without knowing the gym's timezone. `overloadWeekStreak` is the
member's current progressive-overload streak in weeks, as of `today` whatever the month asked for, by the same rule
as the overload badges (`badges/domain/streaks.ts`, looking back 16 weeks). It is read-only: unlike the badge
collection, this endpoint judges and awards no badges.

#### GET /gyms/:gymId/deload-weeks · POST /gyms/:gymId/deload-weeks · DELETE /gyms/:gymId/deload-weeks/:weekStart
Deload weeks: planned lighter weeks (Monday–Sunday, gym timezone) that pause the progressive-overload streak.
Members only, always the caller's own. `GET` → `{ currentWeek, previousWeek, weeks, canMarkCurrent, canMarkPrevious,
nextAvailableWeek, windowWeeks }` (Mondays as YYYY-MM-DD; `nextAvailableWeek` is the first Monday that can be marked
when the window blocks this week, else null). `POST { "weekStart": "YYYY-MM-DD" }` marks that week, which must be this
week or last week (`422 DELOAD_WEEK_NOT_ALLOWED`); at most one in any `windowWeeks` (4) weeks (`422
DELOAD_LIMIT_REACHED`). `DELETE …/:weekStart` unmarks this week only (`422 DELOAD_WEEK_NOT_ALLOWED` for another week,
`404 DELOAD_WEEK_NOT_FOUND`). Both return the `GET` shape, after re-checking badges.

#### GET /gyms/:gymId/workout-sessions/last-sets?exerciseIds=a,b
What the caller did last time for each exercise (up to 30 ids), to pre-fill reps and weight:
`[{ exerciseId, performedAt, sets: [...] }]`. Exercises never done are left out.

---

### Workout routines

A member's saved workouts (e.g. "Push Day"), reusable on any day. Members only, always the caller's own; at most 50.
Called routines so they aren't confused with the AI weekly plan.

#### GET /gyms/:gymId/workout-routines
`[{ id, name, createdAt, updatedAt, exercises: [{ exercise, restSeconds, targetSets }] }]`, most recently changed first.

#### POST /gyms/:gymId/workout-routines · PUT /gyms/:gymId/workout-routines/:routineId
```json
{ "name": "Push Day", "exercises": [{ "exerciseId": "…", "restSeconds": 90, "targetSets": 3 }] }
```
1–30 exercises; `restSeconds` 0–600 (default 90), `targetSets` 1–20 (optional). PUT replaces the name and the whole
list. Errors: `422 UNKNOWN_EXERCISE`, `422 ROUTINE_NAME_REQUIRED`, `422 ROUTINE_LIMIT_REACHED`, `404 ROUTINE_NOT_FOUND`.

#### DELETE /gyms/:gymId/workout-routines/:routineId
`204`. Sessions started from it keep their sets and lose the link.

---

### Exercise library

The global exercise list (free-exercise-db). Any signed-in user. A **library exercise** is
`{ id, name, category, level, equipment, primaryMuscles, isCommon, muscleGroup, muscleClipUrl, imageUrls }`.

#### GET /exercise-library?search=&primaryMuscle=&category=&page=1&limit=30
For the exercise picker. Common exercises first, then by name. `search` matches part of the name;
`primaryMuscle` is a `LibraryMuscle` value (`chest`, `middle back`, …); `category` a `LibraryExerciseCategory`
(`STRENGTH`, `STRETCHING`, …). `limit` up to 100. Response: `{ data: [...], meta: { total, page, limit } }`.

#### POST /exercise-library/resolve
`{ "names": ["Side Lateral Raise", …] }` (1–50) → `[{ name, exercise }]`, matched case-insensitively. Used to start an
AI plan day as a logged workout; `exercise` is null for names outside the library (older AI plans).

---

### Renewals

#### POST /gyms/:gymId/members/:id/renew
Renew a member's membership.

**Requires `members.manage` permission.**

Request:
```json
{ "planId": "<planId>" }
```

Response `201`:
```json
{
  "id": "<renewalId>",
  "memberId": "<memberId>",
  "newExpiryDate": "2026-06-20",
  "renewedAt": "2026-04-20T10:00:00Z"
}
```

`amountPaid` is at most 10,000,000; `paymentMethod` at most 50 characters, `notes` at most 500.
Accepts an `Idempotency-Key` header: a retry with the same key replays the first answer. Two renewals of the
same member at once: one is recorded, the other answers `409 RENEWAL_CONFLICT` (nothing recorded).

---

#### GET /gyms/:gymId/members/:id/renewals?limit=50
Renewal history for a member, newest first.

**Requires `members.details` permission.**

Query params:
- `limit` — default 50, max 200.

Response `200`: array of renewal records. `404 MEMBER_NOT_FOUND` for a member of another gym.

---

### Announcements

#### GET /gyms/:gymId/announcements
List announcements.

**Requires auth.**

Visibility rules:
- Staff with `announcements.manage` → all statuses (filter with `?status=DRAFT`)
- Everyone else → `PUBLISHED` only

Query params:
- `status` — `DRAFT` | `SCHEDULED` | `PUBLISHED` | `EXPIRED` | `ARCHIVED` (staff only)

Response `200`:
```json
[
  {
    "id": "<announcementId>",
    "title": "Gym closes early Friday",
    "content": "We will close at 5pm this Friday.",
    "status": "PUBLISHED",
    "isPinned": false,
    "publishAt": "2026-04-20T08:00:00Z",
    "expiresAt": null,
    "createdByUser": { "id": "...", "fullName": "Dev Manager" },
    "createdAt": "2026-04-19T10:00:00Z",
    "readAt": "2026-04-20T09:12:00Z"
  }
]
```

Pinned announcements always appear first.

`readAt` is when the caller read the announcement (`POST …/:id/read`), or `null` if they haven't.
`publishAt` is when it went (or goes) live; it is set for every published or scheduled announcement.

---

#### POST /gyms/:gymId/announcements
Create an announcement.

**Requires `announcements.manage` permission.**

Request:
```json
{
  "title": "Friday Closure",
  "content": "We close at 5pm this Friday.",
  "isPinned": false,
  "publishAt": null,
  "expiresAt": "2026-04-25T00:00:00Z"
}
```

`publishAt` rules:
- `null` → status set to `PUBLISHED` immediately, and `publishAt` stored as now
- Past → status set to `PUBLISHED` immediately
- Future ISO date → status set to `SCHEDULED`

The same rules apply when a PATCH includes `publishAt` (`null` publishes now).
`expiresAt` must be in the future and after `publishAt`, or members would never see the post.

Response `201`: created announcement object.

Errors:
- `422 ANNOUNCEMENT_EXPIRY_IN_PAST`
- `422 ANNOUNCEMENT_EXPIRY_BEFORE_PUBLISH`

---

#### PATCH /gyms/:gymId/announcements/:id
Update an announcement.

**Requires `announcements.manage` permission.**

Cannot update `EXPIRED` or `ARCHIVED` announcements.

Request (all fields optional):
```json
{
  "title": "Updated title",
  "isPinned": true,
  "publishAt": "2026-04-21T09:00:00Z"
}
```

Response `200`: updated announcement.

A new `expiresAt` must be in the future, and changing either date must keep `expiresAt` after `publishAt`.

Errors:
- `409 ANNOUNCEMENT_NOT_EDITABLE`
- `422 ANNOUNCEMENT_EXPIRY_IN_PAST`, `422 ANNOUNCEMENT_EXPIRY_BEFORE_PUBLISH`

---

#### DELETE /gyms/:gymId/announcements/:id
Archive an announcement.

**Requires `announcements.manage` permission.**

Can archive `DRAFT`, `SCHEDULED`, or `PUBLISHED`. Cannot archive `EXPIRED` or already `ARCHIVED`.

Response `200`:
```json
{ "id": "...", "status": "ARCHIVED" }
```

Errors:
- `409 ANNOUNCEMENT_NOT_ARCHIVABLE`

---

#### POST /gyms/:gymId/announcements/:id/read
Mark a `PUBLISHED` announcement as read by the caller.

**Requires auth. Idempotent — safe to call multiple times.**

Response `200`:
```json
{ "ok": true }
```

Errors:
- `404 ANNOUNCEMENT_NOT_FOUND` — not found or not `PUBLISHED`

---

### Chat (REST)

REST endpoints for loading message history. Real-time messaging uses WebSocket (see below).

Each channel is a conversation: use the channel `id` from `GET /gyms/:gymId/channels` as `conversationId`.
`GET /gyms/:gymId/conversations/default` still returns General (the default channel).

**Who can read and post** (same check over REST and the socket `join`):
- **General** (`isDefault: true`): everyone in the gym. They're enrolled the first time they use it.
- **Other channels:** people who joined or were approved (`403 NOT_CONVERSATION_MEMBER` otherwise). Staff with
  `chat.manage` read and post in every channel; they're enrolled when they open one.
- **Archived channels:** `404 CONVERSATION_NOT_FOUND` for members. Moderators can read the history and delete
  messages, but nobody can post or react (`409 CHANNEL_ARCHIVED`).

**Dev fixture conversation ID (General): `00000000-0000-0000-0000-000000000008`**

---

### Chat channels

See `docs/02-domains/community-chat.md` → Channels. All need a gym token (`403 GYM_ACCESS_DENIED` for org tokens on
the routes about the caller's own place in chat: list, join, cancel, leave). Managing needs `chat.channels.manage`
(Owner and Staff). A channel of another gym returns `404 CHANNEL_NOT_FOUND`.

`ChannelSummary`: `{ "id", "name", "description": null, "isDefault": false, "requiresApproval": true, "archived": false, "createdAt" }`

`ChannelView` = `ChannelSummary` plus:
```json
{
  "memberCount": 12,
  "joined": false,
  "joinRequest": { "id": "…", "status": "PENDING", "createdAt": "…", "decidedAt": null },
  "unreadCount": 0,
  "lastReadAt": null
}
```
- `joined` is always true for General and for moderators (`chat.manage`).
- `joinRequest` is the caller's latest `PENDING` or `DECLINED` request when they haven't joined, otherwise `null`.
- `unreadCount`: messages from others since `lastReadAt`, leaving out deleted messages and people the caller
  blocked. `0` for channels the caller isn't in.

| Route | Body / response |
|---|---|
| `GET /gyms/:gymId/channels` | `ChannelView[]`: General first, then by name. Archived channels are left out |
| `GET /gyms/:gymId/channels/archived` | `chat.channels.manage`. `ChannelView[]` of archived channels |
| `POST /gyms/:gymId/channels` | `chat.channels.manage`. `{ "name": "Run club", "description"?: "…", "requiresApproval"?: false }` → `201 ChannelSummary` |
| `PATCH /gyms/:gymId/channels/:channelId` | `chat.channels.manage`. Any of `name`, `description` (`null` or `""` clears it), `requiresApproval` → `ChannelSummary`. Switching approval off lets everyone waiting in, and each of them gets `channel.request` (`APPROVED`) and the same push as an approval |
| `POST /gyms/:gymId/channels/:channelId/archive` | `chat.channels.manage`. → `ChannelSummary` (`archived: true`). Archiving twice changes nothing |
| `POST /gyms/:gymId/channels/:channelId/restore` | `chat.channels.manage`. → `ChannelSummary` (`archived: false`) |
| `POST /gyms/:gymId/channels/:channelId/join` | Open channel → `{ "joined": true, "joinRequest": null }`. Needs approval → `{ "joined": false, "joinRequest": { "status": "PENDING", … } }`; asking again returns the same request. Moderators join straight away |
| `DELETE /gyms/:gymId/channels/:channelId/join-request` | Withdraws the caller's pending request → `204`. `404 JOIN_REQUEST_NOT_FOUND` if there is none |
| `POST /gyms/:gymId/channels/:channelId/leave` | `204`. `422 CANNOT_LEAVE_DEFAULT_CHANNEL` for General |
| `GET /gyms/:gymId/channels/join-requests?page=1&limit=20&channelId=` | `chat.channels.manage`. Pending requests, oldest first (archived channels left out): `{ "data": [{ "id", "createdAt", "user": { "id", "fullName" }, "channel": { "id", "name" } }], "meta": { "total", "page", "limit", "totalPages" } }`. `limit` ≤ 50 |
| `POST /gyms/:gymId/channels/join-requests/:requestId/approve` | `chat.channels.manage`. Adds the person → `{ "id", "status": "APPROVED" }`, sends them `channel.request` and a push ("You're in! You can now chat in <channel>.", data `{ type: "CHANNEL_JOIN_APPROVED", screen: "channel", conversationId, name }`) |
| `POST /gyms/:gymId/channels/join-requests/:requestId/decline` | `chat.channels.manage`. → `{ "id", "status": "DECLINED" }`. They can ask again |

Rules: names are 2–40 characters once trimmed (inner spaces collapsed) and unique per gym ignoring case, General
included. Descriptions are up to 200 characters. A gym has up to 50 active channels. General can be renamed but
can't need approval, be archived or be left.

Errors: `422 CHANNEL_NAME_INVALID`, `422 CHANNEL_DESCRIPTION_INVALID`, `409 CHANNEL_NAME_TAKEN`,
`409 CHANNEL_LIMIT_REACHED`, `409 CHANNEL_ARCHIVED` (editing an archived channel, or deciding a request for one),
`422 DEFAULT_CHANNEL_ALWAYS_OPEN`, `422 CANNOT_ARCHIVE_DEFAULT_CHANNEL`, `422 CANNOT_LEAVE_DEFAULT_CHANNEL`,
`404 JOIN_REQUEST_NOT_FOUND`, `409 JOIN_REQUEST_ALREADY_DECIDED`.

---

#### GET /gyms/:gymId/conversations/:conversationId/messages
Load message history (paginated, newest first).

**Requires auth. Caller must be a conversation member.**

Query params:
- `limit` — number of messages to return (default 50, max 100)
- `before` — ISO-8601 timestamp; returns messages sent before this point (cursor). The cursor's whole
  millisecond is included, because `sent_at` is stored to the microsecond and returned to the millisecond

Response `200`:
```json
[
  {
    "id": "<msgId>",
    "conversationId": "<convId>",
    "senderId": "<userId>",
    "type": "TEXT",
    "content": "Hello everyone!",
    "isDeleted": false,
    "isPinned": false,
    "sentAt": "2026-04-20T10:00:00Z",
    "editedAt": null,
    "sender": { "id": "...", "fullName": "Dev Manager" },
    "reactions": [
      { "userId": "...", "emoji": "👍", "reactedAt": "..." }
    ],
    "replyTo": null
  }
]
```

Deleted messages still appear in history with `content: null` and `isDeleted: true`.
Render them as _"This message was deleted"_.

Pagination: to load older messages, pass the `sentAt` of the oldest message in the current batch as `before`.
The next page starts with that message (and any sent in the same millisecond) again, so drop messages you already
have by `id`. A page shorter than `limit` is the last one.

---

#### DELETE /gyms/:gymId/members/me/device-token
Sign-out: removes the caller's push token so the device stops getting their pushes. Body `{ "token": "<expo push token>" }`.
Only a token registered to the caller is deleted; the answer is `204` either way.

---

#### POST /gyms/:gymId/conversations/:conversationId/messages
Send a message via REST (alternative to WebSocket).

**Requires auth. Members must have `ACTIVE` membership.**

Request:
```json
{
  "content": "Hello!",
  "replyToId": "<msgId-optional>"
}
```

Response `201`: created message object.

At most 30 messages per person per minute, over REST and the socket together (`429 CHAT_RATE_LIMITED`).

Errors:
- `403 NOT_CONVERSATION_MEMBER`
- `403 MEMBERSHIP_NOT_ACTIVE`
- `404 CONVERSATION_NOT_FOUND`
- `409 CHANNEL_ARCHIVED`

---

#### DELETE /gyms/:gymId/conversations/:conversationId/messages/:msgId
Soft-delete a message.

**Requires auth. Only sender or staff with `chat.manage` permission.**

Response `200`:
```json
{ "id": "...", "isDeleted": true }
```

Errors:
- `404 MESSAGE_NOT_FOUND`
- `403 MESSAGE_CANNOT_DELETE`

---

#### POST /gyms/:gymId/conversations/:conversationId/messages/:msgId/react
Toggle an emoji reaction (add if absent, remove if present).

**Requires auth. Caller must be a conversation member.**

Request:
```json
{ "emoji": "👍" }
```

Response `200`:
```json
{ "action": "added", "emoji": "👍" }
```
or
```json
{ "action": "removed", "emoji": "👍" }
```

`emoji` must be exactly one emoji (skin tones, flags and joined emoji count as one); anything else is `400`.
One person can have at most 6 different reactions on a message (`409 REACTION_LIMIT_REACHED`; removing one
still works), and make at most 60 reactions a minute over REST and the socket together (`429 CHAT_RATE_LIMITED`).

---

#### Chat safety: report, block, community rules, moderation
See `docs/02-domains/community-chat.md` → Safety. All need auth; staff routes need `chat.manage`.

| Route | Body / response |
|---|---|
| `GET /gyms/:gymId/chat/rules` | `{ "version": 1, "rules": ["…"], "accepted": false, "required": false }` (`required` follows `COMMUNITY_RULES_ENFORCED`) |
| `POST /gyms/:gymId/chat/rules/accept` | `{ "version": 1 }` → the same shape with `accepted: true`. `422 RULES_OUTDATED` for an old version |
| `POST /gyms/:gymId/chat/messages/:messageId/report` | `{ "reason": "SPAM" \| "HARASSMENT" \| "HATE" \| "SEXUAL" \| "VIOLENCE" \| "OTHER", "note"?: "…" }` → `{ "ok": true }`. Outside General, the caller must be in the channel (or have `chat.manage`) |
| `GET /gyms/:gymId/chat/blocks` | `[{ "userId", "fullName", "blockedAt" }]` |
| `POST /gyms/:gymId/chat/blocks` | `{ "userId": "…" }` → `{ "ok": true }` |
| `DELETE /gyms/:gymId/chat/blocks/:userId` | `204` |
| `GET /gyms/:gymId/chat/reports?page=1&limit=20` | `chat.manage`. `{ "data": [{ "messageId", "conversation", "content", "sender", "sentAt", "reportCount", "latestReportAt", "reports": [{ "reason", "note", "reporter", "createdAt" }] }], "meta": { "total", "page", "limit", "totalPages" } }` |
| `POST /gyms/:gymId/chat/reports/:messageId/dismiss` | `chat.manage`. Keeps the message → `{ "ok": true, "status": "DISMISSED", "reportsClosed": 2 }` |
| `POST /gyms/:gymId/chat/reports/:messageId/remove` | `chat.manage`. Removes the message and sends `message.deleted` → `status: "REMOVED"` |

`GET …/messages` leaves out messages from people the caller blocked and hides their text quoted in replies. Live
`message.new` events skip people who blocked the sender. With `COMMUNITY_RULES_ENFORCED=true`, members get
`403 COMMUNITY_RULES_NOT_ACCEPTED` when posting before accepting the rules.

---

#### POST /gyms/:gymId/conversations/:conversationId/read
Update `last_read_at` to now. Used to track unread count.

**Requires auth. Caller must be a conversation member.**

Response `200`:
```json
{ "lastReadAt": "2026-04-20T10:05:00Z" }
```

---

## WebSocket — Real-time Chat

The WebSocket gateway runs on the `/chat` namespace. It handles real-time message delivery alongside the REST endpoints.

**Use REST for:** loading history, initial page load.
**Use WebSocket for:** sending messages, receiving new messages, reactions, deletions.

---

### Connection

```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:9001/chat', {
  auth: { token: '<gym-jwt>' },   // gym JWT — org tokens are rejected
  transports: ['websocket'],
});

socket.on('connect', () => console.log('Connected'));
socket.on('error', (err) => console.error(err)); // { code, message }
socket.on('disconnect', () => console.log('Disconnected'));
```

If the token is invalid or expired, or the person no longer has active staff access or a membership that signs in
at the token's gym, the server emits `error` (`{ code: 'UNAUTHORIZED' }`) and disconnects.

A socket lives only as long as the access token it connected with. At the token's expiry the server emits
`error` with `{ code: 'TOKEN_EXPIRED' }` and disconnects; an event sent after expiry is answered
`{ error: 'TOKEN_EXPIRED' }`. Clients refresh the access token and reconnect. Sockets are also closed on sign-out,
when the person's sessions are revoked, when their staff roles or their role's settings change, and when the gym
is suspended; clients reconnect with a current token (and stop if refresh fails).

---

### Client → Server events

All events use the **acknowledgement** pattern — the second argument to `socket.emit` is a callback with the server's response.

```js
socket.emit('<event>', payload, (ack) => {
  if (ack.error) { /* handle error */ }
  else { /* ack.ok === true */ }
});
```

---

#### `join`
Subscribe to a conversation room. Must be called before receiving real-time events for a conversation.

```js
socket.emit('join', { conversationId: '<id>' }, (ack) => {
  // ack: { ok: true } | { error: 'CONVERSATION_NOT_FOUND' | 'NOT_CONVERSATION_MEMBER' }
});
```

Call `join` for each conversation the client needs to receive events from. On reconnect, re-join all rooms.
`join` enrols nobody except in General (and moderators in any channel): a channel that needs approval returns
`NOT_CONVERSATION_MEMBER` until the request is approved. Leaving a channel takes the person's sockets out of its
room; archiving a channel empties its room.

---

#### `message.send`
Send a message. The server broadcasts `message.new` to all room members (including the sender).

```js
socket.emit('message.send', {
  conversationId: '<id>',
  content: 'Hello!',
  replyToId: '<msgId>',   // optional
}, (ack) => {
  // ack: { ok: true, message: { id, content, sender, sentAt, ... } }
  //    | { error: 'MEMBERSHIP_NOT_ACTIVE' | 'NOT_CONVERSATION_MEMBER' | ... }
});
```

---

#### `message.delete`
Soft-delete a message. The server broadcasts `message.deleted` to the room.

```js
socket.emit('message.delete', {
  conversationId: '<id>',
  messageId: '<msgId>',
}, (ack) => {
  // ack: { ok: true } | { error: 'MESSAGE_NOT_FOUND' | 'MESSAGE_CANNOT_DELETE' }
});
```

---

#### `message.react`
Toggle an emoji reaction. The server broadcasts `message.reaction` to the room.

```js
socket.emit('message.react', {
  conversationId: '<id>',
  messageId: '<msgId>',
  emoji: '👍',
}, (ack) => {
  // ack: { ok: true, action: 'added' | 'removed', emoji: '👍' }
  //    | { error: 'MESSAGE_NOT_FOUND' | 'NOT_CONVERSATION_MEMBER' }
});
```

---

#### `conversation.read`
Update `last_read_at` to now. No broadcast — per-user state only.

```js
socket.emit('conversation.read', { conversationId: '<id>' }, (ack) => {
  // ack: { ok: true, lastReadAt: '2026-04-20T10:05:00Z' }
  //    | { error: 'NOT_CONVERSATION_MEMBER' }
});
```

---

### Server → Client events

These events are broadcast to the conversation room.

---

#### `message.new`
A new message was sent by any room member.

```js
socket.on('message.new', (message) => {
  // message: full message object (same shape as REST response)
  // { id, conversationId, senderId, content, type, isDeleted, sentAt, sender, reactions, replyTo }
});
```

---

#### `message.deleted`
A message was soft-deleted.

```js
socket.on('message.deleted', ({ messageId, conversationId }) => {
  // Update the message in local state: content = null, isDeleted = true
  // Render as "This message was deleted"
});
```

---

#### `message.reaction`
A reaction was added or removed.

```js
socket.on('message.reaction', ({ messageId, conversationId, userId, action, emoji }) => {
  // action: 'added' | 'removed'
  // Update reaction list for that message in local state
});
```

---

#### `channel.request`
Sent to one person's own sockets (not a room) when staff approve or decline their join request.

```js
socket.on('channel.request', ({ conversationId, status }) => {
  // status: 'APPROVED' | 'DECLINED' — refetch GET /gyms/:gymId/channels
});
```

---

### Recommended client flow

```
1. Connect to /chat with JWT
2. Load message history via REST GET .../messages (last 50)
3. emit 'join' for the conversation
4. Listen for 'message.new', 'message.deleted', 'message.reaction'
5. To send: emit 'message.send', add to local state from ack
6. On scroll up: load older messages via REST with before= cursor
7. On app foreground / tab focus: emit 'conversation.read'
```

---

## Permissions reference

| Permission | Grants access to |
|------------|-----------------|
| `members.view` | Member list and detail: name and status only |
| `members.details` | Contact details, plan, prices, renewals, fitness profile, QR, weight logs |
| `members.create` / `members.edit` / `members.renew` / `members.suspend` / `members.delete` | Member operations |
| `staff.manage` | Invite, deactivate, assign roles to staff |
| `plans.manage` | Create and update membership plans |
| `checkins.view` | View check-in history and active list |
| `checkins.manage` | Create and close check-ins |
| `announcements.manage` | Create, update, archive announcements |
| `chat.manage` | Moderate community chat: delete any message, the reports queue, read and post in every channel |
| `chat.channels.manage` | Create, edit, archive and restore channels; approve or decline join requests (Owner, Staff) |
| `leaderboard.submit.self` | Members: `POST /gyms/:gymId/leaderboard/photos` and `POST /gyms/:gymId/leaderboard/submissions` for their own PR (member from the token, always `PENDING`). A body `memberId` needs `leaderboard.review` and is approved at once |
| `gym.manage` | Update gym profile and schedules |

Permissions are derived from roles at login and refresh, and embedded in the JWT. `OWNER` has every permission;
the Staff and Trainer sets are in `docs/02-domains/staff-and-rbac.md`. The full key list is the `Permission` enum.
Lift ladders (`GET/PUT badges/ladders`) need `leaderboard.manage`.
`PUT /gyms/:gymId/leaderboard/config` (`leaderboard.manage`) takes the whole config: each listed lift is saved, and
any lift left out of the list is switched off.

---

## Dev fixture IDs

Stable across re-seedings. Safe to use in Postman collections and tests.

| Entity | ID |
|--------|----|
| Organization | `00000000-0000-0000-0000-000000000001` |
| Gym | `00000000-0000-0000-0000-000000000002` |
| Owner user (manager@devgym.com) | `00000000-0000-0000-0000-000000000003` |
| Staff user (staff@devgym.com) | `00000000-0000-0000-0000-00000000000a` |
| Trainer user (trainer@devgym.com) | `00000000-0000-0000-0000-00000000000b` |
| Member user (member@devgym.com) | `00000000-0000-0000-0000-000000000004` |
| gym_staff record | `00000000-0000-0000-0000-000000000005` |
| gym_members record | `00000000-0000-0000-0000-000000000006` |
| Membership plan | `00000000-0000-0000-0000-000000000007` |
| Community conversation | `00000000-0000-0000-0000-000000000008` |

Credentials:
- `manager@devgym.com` / `Password123!` — OWNER, all permissions
- `staff@devgym.com` / `Password123!` — STAFF
- `trainer@devgym.com` / `Password123!` — TRAINER (members' name and status only)
- `member@devgym.com` / `Password123!` — ACTIVE member

### AI assistant & usage

#### POST /gyms/:gymId/insights/query
`{ "message": "…", "history": [{ "role": "user" | "assistant", "content": "…" }] }`. Owner and Staff
(`insights.query`). Only the last 6 history turns are used.
Errors: `403 FEATURE_NOT_AVAILABLE`, `429 AI_ALLOWANCE_EXCEEDED` (monthly pool, message gives the reset date),
`429 AI_DAILY_LIMIT_REACHED` (Owner 40 / Staff 15 per day), `429 RATE_LIMITED`. Revenue tools need `reports.view`.
The tools' dates (`today`, `yesterday`, `this_week` and `last_week` from Monday, `this_month`, `last_month`, trend
periods) are the gym's calendar days (`gyms.timezone`), and times in `steps[].data` are the gym's wall clock
(`{ "date", "time": "HH:MM", "timeZone" }`, never UTC); see `docs/02-domains/ai-usage.md`. The
`get_member_checkin_status` step's data is
`{ found, member, date, timeZone, checkedIn, count, lastCheckInOnDate, previousCheckIn }` (it replaced
`lastCheckInAt`, a UTC timestamp).

Returns `{ answer, toolsUsed, steps, pendingAction }`. `pendingAction` is null unless the assistant proposed an action
(register, renew, suspend or reactivate a member). Proposed actions never run on their own:
```json
{
  "id": "6f1c…",
  "action": "suspend_member",
  "summary": "Suspend Juan Cruz (MBR-0001). They won't be able to check in until reactivated.",
  "confirmLabel": "Suspend",
  "expiresAt": "2026-11-27T10:10:00.000Z"
}
```

#### POST /gyms/:gymId/insights/actions/:actionId/confirm
Runs a proposed action. It works only for the person it was proposed to, within 10 minutes, and only once. The
action's own permission (`members.create`, `members.renew`, `members.suspend` or `members.edit`) is checked when it is
proposed and again when it runs. No AI call, so it doesn't count toward the allowance.
Returns `{ "ok": true, "message": "Suspended Juan Cruz." }`. `404 ACTION_NOT_FOUND` when it expired, was already
handled, or isn't yours. Errors from the action itself (e.g. `403 PERMISSION_DENIED`) pass through.
A confirm that fails still uses up the action, so the user asks the assistant again. Cases that would certainly
fail (already suspended, already active, renewing with no plan) are refused when proposed instead.

#### POST /gyms/:gymId/insights/actions/:actionId/cancel
Drops a proposed action. `204`, also when there was nothing to cancel.

#### GET /gyms/:gymId/insights/usage
```json
{
  "assistant": {
    "pool": { "usedUsdMicros": 625000, "capUsdMicros": 2500000, "usedPct": 25, "resetsAt": "2026-11-30T16:00:00.000Z", "resetsOn": "2026-12-01" },
    "today": { "used": 3, "limit": 15 }
  },
  "members": { "usedUsdMicros": 0, "capUsdMicros": 3500000, "usedPct": 0, "resetsAt": "…" },
  "canAskRevenue": false
}
```
`assistant` is null without an active subscription or when the plan doesn't include the assistant. `members` is
returned only with `reports.view`. `resetsOn` is the reset day in the gym's timezone; show that, not `resetsAt`.
Member AI endpoints also return `429 GYM_AI_ALLOWANCE_EXCEEDED` when the gym's member pool is used up. See
`docs/02-domains/ai-usage.md`.

#### PATCH /admin/billing-plans/:id
System admin only. Sets a billing plan's monthly AI caps per gym, in dollars (0–1000, at most 2 decimals; 0 turns
that pool off).
```json
{ "assistantAiCapUsd": 2.5, "memberAiCapUsd": 3.5 }
```
Returns the plan with `assistantAiCapUsdMicros` and `memberAiCapUsdMicros`. `GET /admin/billing-plans` now includes
both caps. `400 INVALID_ID` for a non-UUID id, `404 PLAN_NOT_FOUND` for an unknown plan. The change is logged old → new.

#### GET /admin/audit-log
System admin only. The admin audit trail, newest first: every change made through the admin API. Query:
`page` (default 1), `limit` (1–100, default 50), optional `targetType` (`GYM`, `SUBSCRIPTION`, `SIGNUP_REQUEST`,
`SAAS_PLAN`, `BILLING_PLAN`, `INVOICE`, `ORGANIZATION`) and `targetId` (UUID) for one record's history.
```json
{
  "entries": [
    {
      "id": "<uuid>",
      "adminId": "<uuid>",
      "action": "GYM_STATUS_CHANGED",
      "targetType": "GYM",
      "targetId": "<gymId>",
      "before": { "status": "ACTIVE" },
      "after": { "status": "SUSPENDED" },
      "ipSubject": "203.0.113.7",
      "requestId": "<x-request-id>",
      "createdAt": "2026-12-28T10:00:00.000Z"
    }
  ],
  "total": 1, "page": 1, "limit": 50, "pages": 1
}
```
`before`/`after` hold ids, statuses, dates and amounts only (no names, emails, notes or reasons). `ipSubject` is the
IPv4 address or the IPv6 /64. Entries can't be edited or deleted: there is no route for it, and the table refuses it.

#### Admin console errors
Every `/admin/*` path id must be a UUID: anything else answers `400 INVALID_ID` before any lookup. Unknown ids answer
`404` with a code: `GYM_NOT_FOUND` (gym detail, status, resend invite, and the `gymId` of a lead convert),
`SUBSCRIPTION_NOT_FOUND` (extend trial), `INVOICE_NOT_FOUND` (verify, reject), `PLAN_NOT_FOUND` (subscription and
billing plans; deleting a plan twice is a 404) and `SIGNUP_REQUEST_NOT_FOUND`. Names (gym, organization, owner, plan,
plan features) and the reject reason and lead note are trimmed first, so a blank one answers `400 VALIDATION_FAILED`.
Subscription plans (`POST`/`PATCH /admin/plans`): name 1–100 characters, description up to 500, up to 30 features of
up to 200, prices 0–10,000,000 with at most 2 decimals, member limit 1–1,000,000, sort order 0–1000.
`POST /admin/invoices/:id/verify` records the signed-in admin as `verifiedBy`; nothing in the body sets it.
`GET /admin/stats` `totalUsers` counts the same users as `GET /admin/users` (deleted accounts left out).
`checkInsToday` counts each check-in against its own gym's day. `revenueThisMonth` (invoices paid this month, all
organizations) uses the month in `PLATFORM_TIMEZONE` (default `Asia/Manila`), not the server's.

### Exercise media

#### GET /gyms/:gymId/members/:memberId/ai/exercise-media?name=…
Muscle-map media for one exercise, looked up by name in the exercise library (case and surrounding spaces
ignored). Member-only. `name` is required, at most 100 characters.
```json
{
  "muscleGroup": "middle_back",
  "muscleClipUrl": "https://pub-….r2.dev/v1/middle_back.mp4",
  "imageUrls": [
    "https://pub-….r2.dev/exercises/v1/Bent_Over_Barbell_Row/0.jpg",
    "https://pub-….r2.dev/exercises/v1/Bent_Over_Barbell_Row/1.jpg"
  ]
}
```
`muscleGroup` is one of the `MuscleGroup` enum values (`chest`, `side_delts`, `lats`, …). Common exercises get a
detailed group (side lateral raise → `side_delts`); others get their broad muscle (`shoulders`). It's null when the
exercise has no muscle-map clip (e.g. neck, cardio machines) or isn't in the library (e.g. a name from an AI plan made before the library
moved to free-exercise-db). `muscleClipUrl` is the looping muscle-map clip (4 s MP4, safe to cache for a year);
null when `muscleGroup` is null or `MUSCLE_CLIPS_BASE_URL` isn't set. `imageUrls` are the start and finish
position photos (750×500 JPEG, cacheable for a year); empty when the exercise isn't in the library or
`EXERCISE_IMAGES_BASE_URL` isn't set. `400` when `name` is missing.
There is no GIF: the old dataset's GIFs are © Gym visual and not licensed to FitOps.

### Badges v2

Badges belong to one of three categories: `CONSISTENCY`, `LOYALTY` or `STRENGTH`. A member can equip
one badge per category, so three at most; the database enforces this.

#### GET /gyms/:gymId/members/:memberId/badges/collection
Every badge the gym offers, grouped by category. The member themself, or staff with `members.view`.

Before answering, the API:
- creates default ladders for leaderboard lifts that have none;
- awards any badges the member already qualifies for.

Response `200`: `{ earnedCount, totalCount, categories: [{ category, equipped, badges }] }`.

Each badge has:
- `key` (`catalog:<id>`, `milestone:<id>` or `custom:<id>`);
- `category`, `name`, `description`, `icon`, `color`;
- `tier` (BRONZE / SILVER / GOLD for ladder rungs, cycle wins and tiered catalog badges such as nutrition and
  overload);
- `criteriaType` (catalog badges: the `BadgeCriteriaType` rule, e.g. `NUTRITION_MONTHS`, `OVERLOAD_WEEKS`; null
  otherwise);
- `exercise` (for ladders and milestones);
- `earned` (`{ memberBadgeId, awardedAt, expiresAt, expired, isEquipped, seenAt }`, or `null` when locked);
- `timesEarned`;
- `progress` (`{ current, target, unit }`, or `null`);
- `rarityPct` (the share of active members who hold it) and `rarity` (see below). Both are cached for 15 minutes.

#### PATCH /gyms/:gymId/badges/my/:badgeId
`{ "equipped": true }` equips the badge and unequips the member's other badge in the same category.
`false` unequips it; expired badges can always be unequipped.

#### POST /gyms/:gymId/badges/my/seen
`{ "badgeIds": [<memberBadgeId>, …] }` (1–50 ids) marks the "new badge" celebration as seen.
New badges have `seenAt: null`.

#### GET /gyms/:gymId/badges/equipped
`[{ userId, badges: [{ memberBadgeId, key, category, name, description, icon, color, tier, rarity, awardedAt }], badge }]`.
`badges` is in category order. `badge` (the first badge, old shape) is kept for app versions before Badges v2.
A member's own badge list (`GET badges/my`, `GET members/:memberId/badges`) also carries `rarity`.

#### Badge rarity
`rarity` is `LEGENDARY`, `EPIC` or `null`, based on the share of the gym's **active** members who hold the badge
(`modules/badges/domain/badge-rarity.ts`):
- `LEGENDARY`: 5% or less, in a gym with at least 20 active members.
- `EPIC`: 15% or less, in a gym with at least 10 active members.

Small gyms never get rare badges; otherwise every badge would look rare. Clients draw flames (legendary) or a
glow (epic) around the medal.

#### GET /gyms/:gymId/badges/ladders
For staff with `badges.manage`. Returns the gym's leaderboard lifts:
`[{ exercise, enabled, weights: { BRONZE, SILVER, GOLD } | null, suggested }]`.

#### PUT /gyms/:gymId/badges/ladders/:exerciseId
`{ "enabled": true, "bronzeKg": 60, "silverKg": 80, "goldKg": 100 }` sets a lift's ladder.
The weights must increase, otherwise `422 INVALID_LADDER`. `{ "enabled": false }` switches it off.

**How rungs are earned:**
- A rung is earned by an **approved** lift at or above its weight, using the actual weight lifted.
- One lift can earn several rungs.
- Saving a ladder (or creating the default when a lift joins the leaderboard) also credits lifts already approved.
- Members keep rungs they earned, even if the weights change later.

**Other changes:**
- `POST /gyms/:gymId/badges/custom` accepts an optional `category`; the default is `LOYALTY`.
- Awarding a custom badge now checks that the badge belongs to the gym.
- New badges trigger a push notification (`data.type: "BADGE_EARNED"`).
