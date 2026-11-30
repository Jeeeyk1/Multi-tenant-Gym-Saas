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

## 7. Table Row Actions — Use `RowActionsMenu`

Actions on a table row go in a ⋮ menu at the end of the row: `RowActionsMenu` from `@gym-saas/ui`. Don't put
buttons or "View →" links straight in the row.

```tsx
<RowActionsMenu
  label={`Actions for ${member.user.fullName}`}
  actions={[
    { id: 'view', label: 'View member', icon: personOutline, onSelect: () => router.push(`/dashboard/members/${member.id}`) },
    {
      id: 'deactivate',
      label: 'Deactivate',
      icon: banOutline,
      destructive: true,
      confirm: { title: 'Deactivate Jane Doe?', message: 'They will lose access to the gym.', confirmLabel: 'Deactivate', variant: 'destructive' },
      onSelect: handleDeactivate,
    },
  ]}
/>
```

- Give every action an ionicons icon and a sentence-case label. Mark actions that remove or revoke something
  `destructive` and give them `confirm` options. The menu asks before running them, so don't call `useConfirm`
  inside `onSelect`.
- Return a promise from `onSelect` and the trigger shows a spinner until it settles.
- `label` names the row ("Actions for Jane Doe") so screen readers can tell the menus apart.
- Make the row's main text (usually the name) a link to its detail page as well.
- Controls that edit the row in place, such as role pills, stay inline.
