# Logging & Observability

**Status:** request-correlation logging implemented 2026-07-17. Error tracking (Sentry) added 2026-12-09 for the
API, web, admin and mobile; it is off unless a DSN is set. Structured JSON (pino) is a documented follow-up.

Goal: when a user reports "it broke," an engineer can find exactly what happened from a single
identifier, without guessing by timestamp.

---

## The correlation id (the load-bearing piece)

Every request is assigned an **`X-Request-Id`** and everything about that request is tagged with it.

- **Where it comes from:** `common/middleware/request-id.middleware.ts` (registered first in
  `main.ts`, before helmet). It accepts an inbound `X-Request-Id` — so a trace can span Caddy /
  Cloudflare if they set one — otherwise it mints a UUID.
- **How it propagates:** stored in an `AsyncLocalStorage` scope (`common/context/request-context.ts`)
  opened for the whole request. Any code — services, use cases, guards, the exception filter — can
  read it via `requestContext.getRequestId()` without it being passed through call signatures.
- **Where it surfaces:**
  - On the **response header** `X-Request-Id` (success and failure).
  - In every **error response body** as `requestId` (added by the global exception filter).
  - Prefixed onto **every log line** as `[req:<id>]` by `common/logger/request-context.logger.ts`
    (a `ConsoleLogger` subclass wired via `app.useLogger`). Existing `new Logger(...)` calls become
    correlatable automatically — no per-call change needed.

## What gets logged

- **Successful requests** — `common/interceptors/logging.interceptor.ts`. In development, every
  request (`METHOD url — Nms`). In production, only slow ones (≥ 500 ms, logged at `warn`). Health
  probes are never logged.
- **Failed requests** — `common/filters/global-exception.filter.ts` logs **every** 4xx and 5xx with
  the caller's identity and tenant:
  `METHOD url → <status> <CODE> | user=<sub> type=<gym|org|system_admin> gym=<id> org=<id>`
  (or `anon`). 5xx include the stack trace and log at `error`; 4xx log at `warn`. The `[req:<id>]`
  prefix is added automatically by the logger.

Logs emitted outside a request (cron jobs, bootstrap) simply have no `[req:<id>]` prefix.

---

## Debugging a user-reported issue

1. Get the id. The client shows it from the error body's `requestId` (or read the `X-Request-Id`
   response header from the network tab) — see "Frontend surfacing" below for exactly where this
   is wired up today.
2. On the server: `grep "req:<id>" <pm2 log file>` (`pm2 logs gym-api` locally). One value returns
   the failure line (with user/tenant/status/code) plus any `logger.debug/warn` lines that handler
   emitted during the same request.
3. The failure line tells you *who*, *which gym/org*, *which route*, and the domain error `code`.
   For a 5xx the stack is right there.

---

## Error tracking (Sentry)

Off by default: with no DSN nothing is sent, so local dev, tests and CI behave as before. Each app and each
environment has its own Sentry project or DSN.

| App | Where it starts | Turned on by |
|---|---|---|
| API | `src/instrument.ts` (first import in `main.ts`), settings in `common/observability/sentry.ts` | `SENTRY_DSN` in `/etc/gym-saas/api.env` |
| Web, admin | `src/instrumentation.ts` (server, edge) and `src/instrumentation-client.ts` (browser), settings in `src/lib/sentry-options.ts` | `NEXT_PUBLIC_SENTRY_DSN` at **build** time (the deploy workflow passes it) |
| Mobile | `src/lib/error-reporting.ts`, called from `app/_layout.tsx` | `EXPO_PUBLIC_SENTRY_DSN` at EAS build time |

**What is reported.** The API reports from the global exception filter only, and only responses of 500 and above
(`reportServerError`); 4xx are expected outcomes (validation, auth, business rules) and stay in the logs. The health
probe's 503 isn't reported either (uptime monitoring covers it). Uncaught exceptions and unhandled rejections are
reported by the SDK. Next.js reports server rendering, route handler and middleware errors (`onRequestError`) and
browser errors. Mobile reports JS errors and native crashes.

**Correlation.** Every API event carries the request id as the `request_id` tag (plus `status_code`, `http_method`,
`user_type`, `gym_id`, `organization_id` when known, and the user id). Search Sentry for the id a user quotes, or
take the id from a Sentry event and grep the logs for `req:<id>`.

**What never leaves the server.** SDK v11 replaced `sendDefaultPii` with per-category `dataCollection` switches,
set to collect no user fields beyond the id, no cookies, no request or response bodies, no AI prompts or outputs,
no database values and no local variables. A `beforeSend` scrubber then removes credential headers
(Authorization, Cookie, API keys), sensitive query parameters (`token`, `password`, `code`, …), the whole body of
any `/auth/` request and sensitive keys anywhere else. Mobile sends no screenshots or view hierarchy (screens show
health data).

| Variable | App | Default |
|---|---|---|
| `SENTRY_DSN` | API | unset (off) |
| `SENTRY_ENVIRONMENT` | API | `NODE_ENV` (`test` or `production` in the env file) |
| `SENTRY_RELEASE` | API | set to the image tag by `docker-compose.prod.yml` |
| `SENTRY_TRACES_SAMPLE_RATE` | API | `0` (no performance tracing) |
| `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | web, admin (build args) | unset (off) |
| `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_SENTRY_ENVIRONMENT` | mobile (EAS) | unset (off); the EAS profile sets the environment |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | mobile (EAS) | unset: no source map upload |

Not done yet: source map upload for web and admin (stack traces point at minified bundles), and for mobile until
the Sentry config plugin is enabled and `ios/` regenerated (see `apps/mobile/README.md`). Alert rules (new issue,
5xx spike) are set in the Sentry UI.

---

## Frontend surfacing

**Status: done 2026-07-18** for the highest-traffic error paths; not yet exhaustive across every
call site (see Roadmap).

Every client-side API layer captures `requestId` off the error response and attaches it to the
thrown `Error`, alongside the existing `code`/`statusCode`:
- `apps/mobile/src/services/api.ts` (`request` and `upload`)
- `apps/web/src/lib/api.ts` and `apps/web/src/lib/client-api.ts` (axios `normalizeError`)
- `apps/web/src/lib/actions/settings.ts` (`uploadGymLogo`'s raw `fetch`, doesn't go through the
  axios clients above)

A shared formatter turns that into user-facing text: `formatApiError(err, fallback)` —
`apps/mobile/src/lib/format-error.ts` and `apps/web/src/lib/format-error.ts` (same shape, kept as
two small files rather than a shared package since it's ~5 lines and the platforms don't otherwise
share a lib). Returns `"<message> (Ref: <first 8 chars of requestId>)"` when a request id is
present, else just the message. First 8 chars is a git-style short ref — short enough to read aloud
or screenshot, long enough that `grep`ing it server-side finds the one matching request.

**Wired into today:**
- Mobile: announcement creation (`app/(staff)/announcements.tsx`), chat message deletion
  (`app/(staff)/chat.tsx`), membership renewal (`app/(staff)/member/[id].tsx`).
- Web: gym settings save + schedule save (`components/settings/*.tsx`), and all five member
  actions — register/suspend/reactivate/renew/remove (`lib/actions/members.ts`). The
  `registerMember` "member already exists" branch is intentionally left as a plain message — it's
  an expected validation case, not a bug to trace.

**Not yet wired:** the rest of the app's `Alert.alert`/`toast.error`/inline-error call sites (there
are more across mobile and web) still show a plain fallback message with no reference. They weren't
touched in this pass — scoped to the surfaces most likely to generate a support question first.
Adopting the helper elsewhere is a mechanical, low-risk follow-up (swap the manual
`(err as {message?:string})?.message ?? fallback` for `formatApiError(err, fallback)`).

---

## Conventions

- **Use the NestJS `Logger`, never `console.log`** (also a CLAUDE.md rule). `console.log` bypasses
  the request-id prefix, log levels, and the production slow-only trimming.
- **Never log secrets or full PII** — no passwords, tokens, JWTs, payment references, or raw request
  bodies. Log ids (`user.sub`, `gymId`) and the domain error `code`, not the sensitive payload.
- Prefer `logger.debug(...)` for detail that's useful when tracing a specific request (it won't spam
  production unless the log level is raised) and `logger.warn/error` for things that need attention.
- **Log business events at `log` level as `event key=value …`**, with the ids needed to answer a support
  question: `badges awarded gym=… member=… source=… keys=[…]`, `ladder saved gym=… exercise=… by=… credited=…`,
  `cycle closed cycle=… gym=… awards=…`. Errors carry the same ids and pass `err.stack` as the second
  argument. Background work (crons, fire-and-forget badge checks) catches per item, so one failure doesn't
  stop the rest.
- **Web server components:** read optional data with `getOr(endpoint, fallback)` from `lib/api.ts`, not
  `api.get(...).catch(() => [])`. It logs the endpoint, status, code and request ref to the Next server log.
  When the data is the point of the page, pass `null` as the fallback and render a "Could not load" state.

---

## Roadmap (not yet built)

1. **Frontend: extend `formatApiError` to the remaining call sites** (web + mobile) that don't use
   it yet — see "Not yet wired" above. Mechanical, do incrementally as you touch those files.
2. **Structured JSON logs via `nestjs-pino`.** Replaces the console logger so every line is JSON
   (`{ requestId, context, level, msg, ... }`), filterable with `jq`/log tooling by `gymId` or
   `requestId`. The correlation model above is designed to carry over unchanged. Moderate change
   (swaps the logger); worthwhile once log volume grows.
3. **Sentry source maps** for web, admin and mobile (see "Error tracking" above for what is built).
