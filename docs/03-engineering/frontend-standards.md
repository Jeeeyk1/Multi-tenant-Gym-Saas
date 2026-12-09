# Frontend Standards

Applies to: `apps/web`, `apps/admin`, `apps/landing`, `apps/mobile`

---

## 1. HTTP Requests — Always Use the Custom API Client

**Never use raw `fetch` or an ad-hoc `axios.create()` inside a component or page.**

Each app has a purpose-built axios instance with consistent error normalization. Always use it.

### Server components / server actions / route handlers

```ts
// apps/web/src/lib/api.ts
// apps/admin/src/lib/api.ts
import { api } from '@/lib/api';

const data = await api.get<Gym[]>('/v1/gyms');
await api.patch(`/v1/gyms/${id}/status`, { status: GymStatus.SUSPENDED });
```

- Reads `access_token` / `admin_token` cookie server-side via `next/headers`
- Attaches `Authorization: Bearer <token>` automatically
- Normalizes all errors into a consistent `ApiError` shape

### Client components (`'use client'`)

Client components cannot call `cookies()` — use `clientApi` instead. It calls Next.js route handlers (`/api/...`) on the same origin; the browser sends cookies automatically.

```ts
// apps/web/src/lib/client-api.ts
// apps/admin/src/lib/client-api.ts
import { clientApi } from '@/lib/client-api';

const updated = await clientApi.patch<Gym>(`/api/admin/gyms/${id}/status`, { status: next });
```

### Why not raw fetch?

| | Raw `fetch` | `api` / `clientApi` |
|---|---|---|
| Error handling | Manual per call | Centralized in one place |
| Auth token | Manual per call | Automatic |
| Response typing | Cast manually | Generic `<T>` |
| Provider change | Update every file | Update one file |

---

## 2. Domain Constants — Never Hardcode Strings

**Never write `=== 'ACTIVE'`, `status: 'SUSPENDED'`, or `role === 'manager'` anywhere in frontend code.**

All status values, role names, and domain constants that come from the backend must be imported from `@gym-saas/contracts`.

### Wrong

```ts
const isActive = currentStatus === 'ACTIVE';
const next = isActive ? 'SUSPENDED' : 'ACTIVE';
```

### Correct

```ts
import { GymStatus } from '@gym-saas/contracts';

const isActive = currentStatus === GymStatus.ACTIVE;
const next = isActive ? GymStatus.SUSPENDED : GymStatus.ACTIVE;
```

### Available enums in `@gym-saas/contracts`

| Enum | Values |
|---|---|
| `GymStatus` | `ACTIVE`, `SUSPENDED`, `PENDING` |
| `MemberStatus` | `ACTIVE`, `INACTIVE`, `EXPIRED`, `SUSPENDED` |
| `StaffRole` | `OWNER`, `STAFF`, `TRAINER` |
| `MembershipPlanStatus` | `ACTIVE`, `INACTIVE` |
| `BadgeCategory` | `CONSISTENCY`, `LOYALTY`, `STRENGTH` |
| `BadgeTier` | `GOLD`, `SILVER`, `BRONZE` |
| `BadgeRarity` | `EPIC`, `LEGENDARY` |
| `ReportReason` | `SPAM`, `HARASSMENT`, `HATE`, `SEXUAL`, `VIOLENCE`, `OTHER` |

Add new enums to `packages/contracts/src/enums.ts` and run `pnpm --filter @gym-saas/contracts build` when the backend adds new domain constants.

### Why?

If the backend renames a status value, there is one place to update — the enum. Every frontend file that imports it gets the fix automatically. Scattered string literals break silently and are impossible to find with confidence.

---

## 3. External Integrations — API Only

Frontend and mobile apps must **never**:
- Hold external API keys (Groq, Anthropic, Stripe, etc.)
- Call third-party services directly
- Embed provider-specific SDK logic

All such calls go through the NestJS API. See `docs/01-architecture/system-overview.md` and `CLAUDE.md` for the full rule.

---

## 4. When to Use Server vs Client Components

Default to server components. Only add `'use client'` when the component needs:
- `useState` / `useEffect` / other React hooks
- Browser event handlers
- Browser-only APIs

| Scenario | Pattern |
|---|---|
| Fetch data for a page | Server component + `api` from `lib/api.ts` |
| Mutate data from a form | Server action + `api` from `lib/api.ts` |
| Interactive UI that reads/writes after mount | `'use client'` + `clientApi` from `lib/client-api.ts` |
| Proxy call from client to NestJS | Next.js route handler (`app/api/.../route.ts`) + `api` from `lib/api.ts` |

---

## 5. Type Sharing

Prefer importing shared types from `@gym-saas/contracts` over redefining them locally. Local interface definitions are fine for component-internal shapes that don't correspond to a backend contract.

---

## 6. UI Text — Sentence Case

All UI text in web, mobile, admin and landing uses sentence case, not title case. This covers buttons, page and
section titles, form labels, table headers, tabs, option labels, toasts and alerts.

| Wrong | Correct |
|---|---|
| `Save Changes` | `Save changes` |
| `Check In Member` | `Check in member` |
| `AI Coach` | `AI coach` |

Keep capitals only for:
- proper nouns and brands: FitOps, VerSolutions, GCash, people's and gyms' names;
- acronyms: AI, PRs, JPG;
- the legal document titles **Privacy Policy** and **Terms of Service**.

Feature names such as "AI coach", "AI assistant" and "Community chat" are not proper nouns, so they follow sentence
case. Names that gyms enter (plans, custom badges, their own exercises) are shown as entered; data we ship (the
global exercise library, pricing tier features) follows sentence case.

**Start with a capital.** Every label starts with a capital letter, including subtitles under a number
("Members checked in"). A phrase that continues a number on the same line can stay lowercase ("+3 vs yesterday",
"420 kcal left"). Each part after a "·" separator starts with a capital ("Strength · Tap to resume").

**No forced capitals.** Don't make labels uppercase with styles (Tailwind `uppercase`, React Native
`textTransform: 'uppercase'`, `.toUpperCase()`) or by typing them in capitals. Codes are the exception: gym codes,
hex colours, tokens and initials stay uppercase.

**No raw enum values.** Never show an API value such as `PENDING_PAYMENT` directly. Use a label map, or
`enumLabel()` (`lib/utils.ts` in web and admin, `lib/enum-label.ts` in mobile), which gives "Pending payment".

---

## 7. Tables and Row Actions

Lists with row actions are tables, not cards. Actions go in a ⋮ menu at the end of the row: `RowActionsMenu` from
`@gym-saas/ui`.

```tsx
<RowActionsMenu
  label={`Actions for ${name}`}
  actions={[
    { id: 'edit', label: 'Edit', icon: createOutline, onSelect: onEdit },
    { id: 'archive', label: 'Archive', icon: archiveOutline, destructive: true, confirm: { message: 'This cannot be undone.' }, onSelect: onArchive },
  ]}
/>
```

**Actions**
- Every action has an ionicons icon and a sentence-case label. `label` names the row for screen readers.
- Destructive actions set `destructive` and `confirm`. Don't call `useConfirm` inside `onSelect`.
- Hide actions the API would refuse.
- Row cells are read-only. Edits open a dialog from the menu.

**Layout**
- The header and rows share one grid-template constant, with fixed widths for narrow columns. `auto` columns don't
  line up across rows.
- Column order: name → details → dates → Status → ⋮. When a row stacks, Status moves under the name
  (`-order-1 md:order-none`).
- Only an identifier or a short preview goes under the name. Email, phone and plan get their own column.
- The name links to its detail page. Rows use `hover:bg-hover`.

**Components**
- Modals use `Dialog` from `@gym-saas/ui`, never a hand-built `fixed` overlay: a parent with blur or a transform
  traps those. Close with Cancel, Esc or the backdrop; no ✕. Something shown only once closes only with Done.
- Web and admin: on/off settings use `Switch` from `@gym-saas/ui`. Mobile uses React Native's `Switch` with
  `theme.primary`.

**Status**
- Use a Status column when every row has one, and an inline badge beside the name when it's an exception on a few
  rows. Never both for the same status.
- Use `StatusPill`, and colour only what needs action. Green: active. Amber: pending, suspended, out of hours, auto
  checkout. Red: expired membership, errors. Blue: scheduled, checked in. Grey: inactive, disabled, finished.
  Member statuses come from `MEMBER_STATUS_TONE`.
- Fills without text (bars, dots) use `bg-warning-solid`. Text, and text on a fill, use `warning` / `warning-bg`.
- Roles are not statuses: role pills are neutral.
- A status word keeps one meaning and colour on every screen. Don't dim rows.

---

## 8. Action Feedback — Toasts

- Every save, change or delete shows a toast for its result, network failures included.
- Forms and modals also keep the inline error.
- Actions that navigate on success return a result instead of calling `redirect()`. The client toasts, then
  calls `router.push`.
- No toast where the result shows in place (chat send, AI replies).
- Actions that remove access, data or availability confirm first with `useConfirm` (`variant: 'destructive'`). The
  message says what happens. Turning something back on needs no confirm.
