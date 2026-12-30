# Testing Standards

This document defines the testing strategy, patterns, and conventions for the FitOps API.

---

## Philosophy

- Test behavior, not implementation details.
- A test should break when the behavior is wrong, not when the code is refactored.
- Write tests that you would trust to catch a production regression.
- Do not test NestJS wiring (decorators, module imports) — that is framework behavior. Test your logic.

---

## Test types

### Unit tests

Scope: a single class in isolation. All dependencies mocked.

Use for:
- Use cases (primary target — this is where business logic lives)
- Guards
- Exception filter
- Domain error classes
- Any pure business logic

Do NOT use for:
- Prisma queries in isolation (not meaningful without a real DB)
- DTO validation (covered by e2e)

### Integration tests

Scope: the real Nest app (`AppModule`) on a real Postgres and Redis, called over HTTP with supertest.
See [Integration tests](#integration-tests-1) below.

Use for:
- Tenant isolation (the cross-tenant sweep) and role checks across the whole route table
- Auth flows end to end (sign-in, refresh rotation, invites, password reset, admin MFA)
- Guards that need the real database or Redis (subscription lock, rate limits, lockout)
- Database guards (unique indexes) and how their errors reach the client

---

## File placement

Unit tests live next to the file they test:

```
src/modules/identity/application/use-cases/
  gym-login.use-case.ts
  gym-login.use-case.spec.ts       ← sits here
```

Guards and filters:

```
src/common/guards/
  jwt-auth.guard.ts
  jwt-auth.guard.spec.ts
src/common/filters/
  global-exception.filter.spec.ts
```

---

## What to test per module

### Every use case

Each use case gets a spec file. Test:

| Scenario | Description |
|---|---|
| Happy path | Returns the expected result when inputs are valid |
| Not found | Throws the appropriate DomainError when an entity doesn't exist |
| Forbidden | Throws ForbiddenError when gym scope doesn't match |
| Conflict | Throws ConflictError when a uniqueness constraint would be violated |
| Business rule | Each distinct business rule gets at least one test case |

### Guards

`JwtAuthGuard`:
- Valid Bearer token → returns true, sets `request.user`
- Missing token → throws UnauthorizedException
- Expired/invalid token → throws UnauthorizedException

`PermissionsGuard`:
- Route with no permissions declared → returns true (open to any authenticated user)
- Org-level token on a permissioned route → returns false
- Gym-level token with required permission → returns true
- Gym-level token missing required permission → returns false
- Multiple permissions required — all present → true
- Multiple permissions required — one missing → false

### GlobalExceptionFilter

- DomainError → correct statusCode + code field
- HttpException (NestJS) → maps status code, extracts message
- Unknown error → 500, hides details, logs error

### Cron jobs

- Job acquires lock → runs the work
- Lock already held → skips, no work done
- Job processes items in batches (verify batch size respected)
- Idempotency: running twice does not double-process

---

## Mocking patterns

### Mock PrismaService

Use a typed partial mock object. Never instantiate the real PrismaService in unit tests.

```typescript
const mockPrisma = {
  gymMember: {
    findUnique: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
  },
} as unknown as PrismaService;
```

In the test module:

```typescript
const module = await Test.createTestingModule({
  providers: [
    GymLoginUseCase,
    { provide: PrismaService, useValue: mockPrisma },
  ],
}).compile();
```

### Access tokens

Code signs and verifies tokens through `AccessTokenService` (`common/auth/access-token.service.ts`), never
`JwtService` directly. In a use case spec, mock the method it calls:

```typescript
const mockTokens = {
  signUser: jest.fn().mockReturnValue('signed-token'),
} as unknown as AccessTokenService;
```

Guard specs build a real one, so the audience and secret checks are exercised:

```typescript
const tokens = new AccessTokenService(new JwtService({}), config); // config maps jwt.* keys
```

### Mock ConfigService

```typescript
const mockConfigService = {
  getOrThrow: jest.fn((key: string) => {
    const map: Record<string, string> = {
      'jwt.accessSecret': 'test-secret',
      'jwt.accessExpiresIn': '15m',
      'jwt.refreshExpiresIn': '7d',
    };
    return map[key];
  }),
} as unknown as ConfigService;
```

### Mock RedisService

```typescript
const mockRedisService = {
  acquireLock: jest.fn().mockResolvedValue(true),
  releaseLock: jest.fn().mockResolvedValue(undefined),
  withLock: jest.fn().mockImplementation((_key, _ttl, fn) => fn()),
} as unknown as RedisService;
```

---

## Use case test structure

```typescript
describe('GymLoginUseCase', () => {
  let useCase: GymLoginUseCase;
  let prisma: typeof mockPrisma;

  beforeEach(async () => {
    // reset mocks between tests
    jest.clearAllMocks();

    const module = await Test.createTestingModule({
      providers: [
        GymLoginUseCase,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwtService },
      ],
    }).compile();

    useCase = module.get(GymLoginUseCase);
  });

  describe('execute', () => {
    it('returns tokens when credentials are valid', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(validUser);
      const result = await useCase.execute(validDto);
      expect(result.accessToken).toBeDefined();
    });

    it('throws UnauthorizedError when user does not exist', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      await expect(useCase.execute(validDto)).rejects.toThrow(UnauthorizedError);
    });

    it('throws UnauthorizedError when password is wrong', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(userWithWrongHash);
      await expect(useCase.execute(validDto)).rejects.toThrow(UnauthorizedError);
    });
  });
});
```

Key rules:
- `jest.clearAllMocks()` in `beforeEach` — never let mock state leak between tests
- Use `rejects.toThrow(SomeError)` to assert DomainErrors
- Keep arrange / act / assert clearly separated in each test
- Test one thing per `it` block

---

## Guard test structure

Guards do not use `Test.createTestingModule` — instantiate them directly.

```typescript
describe('PermissionsGuard', () => {
  let guard: PermissionsGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new PermissionsGuard(reflector);
  });

  function buildContext(user: AuthenticatedUser | undefined, permissions: string[]) {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(permissions);
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;
  }

  it('allows access when no permissions are required', () => {
    const ctx = buildContext(gymUser, []);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('denies access for org-level token on permissioned route', () => {
    const ctx = buildContext(orgUser, ['members.view']);
    expect(guard.canActivate(ctx)).toBe(false);
  });
});
```

---

## Naming conventions

| Test subject | File name |
|---|---|
| `GymLoginUseCase` | `gym-login.use-case.spec.ts` |
| `JwtAuthGuard` | `jwt-auth.guard.spec.ts` |
| `PermissionsGuard` | `permissions.guard.spec.ts` |
| `GlobalExceptionFilter` | `global-exception.filter.spec.ts` |
| `AutoCheckoutJob` | `auto-checkout.job.spec.ts` |

---

## What NOT to test

- NestJS module wiring (providers, imports, exports)
- That `@Get()` maps to the right path — that is NestJS behavior
- Prisma query correctness in isolation — test the use case behavior, not the ORM call shape
- DTO `class-validator` rules — tested implicitly in e2e

---

## Running tests

```bash
# run all unit tests
pnpm test

# run with watch mode
pnpm test:watch

# run with coverage
pnpm test:cov
```

These commands run from within `apps/api/`. The root `turbo.json` will add a `test` pipeline.

Shared packages without a test runner use `node:test` against their compiled output:

```bash
pnpm --filter @gym-saas/utils test         # builds, then runs packages/utils/test/*.test.js (CSP builder)
```

## Integration tests

```bash
pnpm --filter @gym-saas/api test:int      # from the repo root
```

Files live in `apps/api/test/integration/` (`*.int-spec.ts`), with their own Jest config
(`apps/api/test/jest-int.config.js`). `pnpm test` never runs them.

**What a run does**

1. `setup/global-setup.ts` gives the run an id (`<pid>_<random>`), creates the run's database, applies every
   migration with `db/scripts/apply-migrations.ts` and the production seeds with `db/scripts/apply-seeds.ts`
   (roles, permissions, plans, exercises; no dev fixtures). It also drops run databases left by runs that were
   killed (their process is gone). Redis is not flushed: the app writes every key under the run's prefix
   (`REDIS_KEY_PREFIX=inttest:<run id>:`), which no other run uses.
2. Each spec file boots the app with `support/test-app.ts`: the same HTTP setup as production
   (`configureApp` in `src/configure-app.ts`), with email, storage, AI providers and push replaced by
   fakes (`support/fakes.ts`) and outbound HTTP refused. Scheduled jobs are stopped.
3. Each file builds its own data with `support/world.ts`: two gyms (A and B) in separate organizations,
   each with an owner, staff, a trainer, two members, a plan, General plus a channel, a message, a join
   request, a check-in, an announcement, a leaderboard exercise with a pending PR, a badge, a food log,
   a routine, a workout, an ACTIVE subscription and an open invoice. Names carry a random tag, so files
   never share records.

**Where it runs**

| | Database | Redis |
|---|---|---|
| Local | `gym_saas_run_<run id>_inttest` on the server in the root `.env` `DATABASE_URL`, dropped when the run ends | db 15 on the root `.env` `REDIS_URL`, keys under `inttest:<run id>:` |
| CI (job "Integration tests") | `TEST_DATABASE_URL` (Postgres 16 service) | `TEST_REDIS_URL` (Redis 7 service), keys under `inttest:<run id>:` |

Runs can go at the same time (two terminals, several worktrees on one Postgres and Redis): each local run has its
own database and every run its own Redis keys, so one run's setup never drops another's database or resets its
counters. `setup/global-teardown.ts` deletes the run's keys (by its prefix only) and drops its database. Setting
`TEST_DATABASE_URL` locally uses that database instead (dropped and created at the start, kept at the end); two runs
with the same `TEST_DATABASE_URL` still collide.

The database name must end with `_inttest` and Redis must be db 15; setup refuses anything else, so a
run can never drop another database or touch another Redis db. Nothing flushes db 15. A test that clears a
counter deletes its exact key (`rate-limits.int-spec.ts`), never a `KEYS` pattern: patterns are not prefixed. Under Jest (`NODE_ENV=test`) the app ignores `.env`
files: `setup/set-env.ts` sets throwaway secrets and blanks every provider key.

**Writing tests**

- Sign in with `gymLogin` / `orgLogin` from `support/http.ts`. Every request gets its own client
  address (`X-Forwarded-For`), so the per-address sign-in limit only applies where a test pins one
  (`api(app, { ip })`).
- Read emailed tokens from the fake: `t.email.lastToken('sendMemberInvite', email)` (staff invitations:
  `'sendStaffInvitation'`).
- Use `uniqueEmail()` for anyone a test creates, so the per-account lockout never carries over.
- Chat socket tests boot with `createTestApp({ listen: true })` (a real port) and connect with
  `socket.io-client` (`chat-socket.int-spec.ts`).

**The cross-tenant sweep** (`cross-tenant.int-spec.ts`) reads every `/gyms/:gymId/...` route from the
running app, so a new route is swept without changes. It checks that gym A's owner, member and
organization owner get 401/403/404 on gym B's URL; that gym A's URL with gym B's record ids (in the
path or the body) answers 403/404; and that gym B's records are unchanged afterwards. When you add a
route:
- with a new path parameter, give it a fixture id in `support/routes.ts`;
- with a validated body, add a sample body in `support/sample-bodies.ts` (otherwise the sweep only
  reaches the validation pipe and reports a 400);
- that answers 2xx for an id it doesn't find in the caller's gym (an empty list, a no-op), list it in
  `SCOPED_LOOKUPS` with the reason.

**The expired-membership sweep** (`expired-membership.int-spec.ts`) calls every non-GET `/gyms/:gymId/...` route as
an expired member (stored `EXPIRED`, and `ACTIVE` past its date at 03:00 Manila) and expects
`403 MEMBERSHIP_NOT_ACTIVE` or a staff-only refusal. `MEMBER_WRITES` is the exact list of refused routes. A new write
route fails it until it has `@RequireActiveMembership()` (add it to `MEMBER_WRITES`) or is listed in
`EXPIRED_ALLOWED` (or `STAFF_ONLY_AFTER_VALIDATION`) with the reason.

## End-to-end tests

See [e2e-testing.md](./e2e-testing.md): the Maestro flows for the member app and the QA agents that run them, and
the Playwright smoke tests for the web portal and admin console (`pnpm --filter @gym-saas/e2e test:full`).
