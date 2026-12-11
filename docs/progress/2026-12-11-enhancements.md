# Progress — 2026-12-11 (enhancements)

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
6. **Landing CSP** from the shared builder in a new middleware (per-request nonce, also on the inline script in the
   root layout), `X-Frame-Options: DENY`. Pages now render per request.
7. **Web sign-in page** takes the gym name from the code lookup only; the `name` query value is ignored and no
   longer added by the code form.
8. **Config and docs:** `.env.example` (web, admin), `docker-compose.prod.yml` (web and admin env lines),
   `infrastructure-security.md` §7. The e2e servers share a random `INTERNAL_PROXY_SECRET` per run.

### Decisions

- **Origin check falls back to the request host** when `ADMIN_URL` is unset, the same rule Next.js uses for server
  actions; cross-site pages can't forge `Origin` or `X-Forwarded-Host`. GET is not checked (no side effects).
- **Landing pages are dynamic now**: a nonce needs per-request rendering. The landing host must run Next.js
  middleware for the CSP to be sent.

### Validation

Web, admin and landing typecheck and lint (no new warnings), landing build, utils tests, Playwright e2e 11/11.
Admin route handlers return 403 without a matching `Origin`, 415 without JSON, 404 for a non-UUID id.

### Next

- Set the same `INTERNAL_PROXY_SECRET` in the api, web and admin environments once the API side is deployed.
