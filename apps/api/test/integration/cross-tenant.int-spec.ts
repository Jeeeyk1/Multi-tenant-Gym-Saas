import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, GymWorld, World } from './support/world';
import { api, gymLogin, orgLogin, PREFIX } from './support/http';
import { fillPath, gymOwnedParams, gymRoutes, Route, routeKey } from './support/routes';
import { sampleBody } from './support/sample-bodies';
import { snapshotGym } from './support/snapshot';
import { PendingActionStore } from '../../src/modules/ai-insights/infrastructure/persistence/pending-action.store';
import { AssistantAction } from '../../src/common/enums';

const G = `${PREFIX}/gyms/:gymId`;

/**
 * Routes that answer 2xx for an id they don't find in the caller's gym, because the lookup is scoped to
 * that gym: they return nothing or do nothing. A 2xx from these still passes only when the response
 * mentions none of the other gym's ids, and the other gym's records are unchanged afterwards.
 */
const SCOPED_LOOKUPS = new Set([
  // Approved PRs at the caller's gym for that exercise: an empty list for another gym's exercise.
  `GET ${G}/leaderboard/:exerciseId`,
  // Cancelling an action that is not the caller's (or already gone) is a no-op by design.
  `POST ${G}/insights/actions/:actionId/cancel`,
  // Marks the caller's own badges as seen; other ids match nothing.
  `POST ${G}/badges/my/seen`,
]);

/**
 * Tenant isolation across every gym-scoped route. The routes come from the running app, so a new
 * `/gyms/:gymId/...` route is swept without changes here.
 *
 * 1. Gym A's callers against gym B's URL (with B's real record ids): never reachable.
 * 2. Gym A's URL with gym B's record ids (in the path or the body): other gyms' records are not found.
 * Afterwards gym B's records are exactly as before.
 */
describe('Cross-tenant sweep', () => {
  let t: TestApp;
  let world: World;
  let routes: Route[];
  let before: Awaited<ReturnType<typeof snapshotGym>>;
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    routes = gymRoutes(t.app);
    await t.app.get(PendingActionStore).save({
      id: world.b.pendingActionId,
      gymId: world.b.gymId,
      userId: world.b.owner.userId,
      action: AssistantAction.SUSPEND_MEMBER,
      input: { memberId: world.b.member1.memberId },
      summary: 'Suspend member',
      confirmLabel: 'Suspend',
      doneMessage: 'Suspended.',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
    tokens.ownerA = (await gymLogin(t.app, world.a.gymCode, world.a.owner.email)).accessToken;
    tokens.staffA = (await gymLogin(t.app, world.a.gymCode, world.a.staff.email)).accessToken;
    tokens.member1A = (await gymLogin(t.app, world.a.gymCode, world.a.member1.email)).accessToken;
    tokens.orgOwnerA = (await orgLogin(t.app, world.a.orgSlug, world.a.owner.email)).accessToken;
    before = await snapshotGym(t.prisma, world.b);
  });
  afterAll(() => t.close());

  interface Outcome {
    route: string;
    caller: string;
    status: number;
    code?: string;
    body: string;
  }

  async function sweep(callers: string[], selected: Route[], urlGym: GymWorld, idsGym: GymWorld): Promise<Outcome[]> {
    const outcomes: Outcome[] = [];
    for (const caller of callers) {
      for (const route of selected) {
        const path = fillPath(route.path, urlGym, idsGym, world);
        const res = await api(t.app).call(route.method, path, tokens[caller], sampleBody(route, idsGym, world));
        outcomes.push({
          route: routeKey(route),
          caller,
          status: res.status,
          code: res.body?.code ?? undefined,
          body: res.text ?? '',
        });
      }
    }
    return outcomes;
  }

  const describeFailures = (failures: Outcome[]) =>
    failures.map((f) => `${f.route} as ${f.caller} → ${f.status}${f.code ? ` ${f.code}` : ''}`).join('\n');

  /** Every id and name of gym B's fixtures, to check that no response mentions them. */
  const foreignMarkers = (g: GymWorld) =>
    Object.values(g)
      .flatMap((v) => (typeof v === 'object' ? Object.values(v as object) : [v]))
      .filter((v): v is string => typeof v === 'string' && v.length >= 8);

  it("gives an org token its own organization on /organizations/me, and nobody else's", async () => {
    const http = api(t.app);
    const mine = await http.get('/organizations/me', tokens.orgOwnerA);
    expect(mine.status).toBe(200);
    expect(mine.body).toMatchObject({ slug: world.a.orgSlug });
    expect((await http.get(`/organizations/${world.b.orgSlug}`, tokens.orgOwnerA)).status).toBe(404);
    expect((await http.get('/organizations/me', tokens.ownerA)).status).toBe(404);
  });

  it('finds the gym-scoped routes from the running app', () => {
    expect(routes.length).toBeGreaterThan(100);
    expect(routes.every((r) => r.path.startsWith(G))).toBe(true);
  });

  it("refuses every gym-scoped route to gym A's callers on gym B's URL", async () => {
    const outcomes = await sweep(['ownerA', 'member1A', 'orgOwnerA'], routes, world.b, world.b);
    const failures = outcomes.filter((o) => ![401, 403, 404].includes(o.status));
    expect(describeFailures(failures)).toBe('');
    expect(outcomes).toHaveLength(routes.length * 3);
  });

  it("does not find other gyms' records through gym A's URL", async () => {
    const withForeignIds = routes.filter(
      (r) => gymOwnedParams(r.path).length > 0 || sampleBody(r, world.b, world) !== undefined,
    );
    const outcomes = await sweep(['ownerA', 'staffA', 'member1A'], withForeignIds, world.a, world.b);
    const markers = foreignMarkers(world.b);
    const failures = outcomes.filter((o) => {
      if ([403, 404].includes(o.status)) return false;
      const scopedEmpty = o.status >= 200 && o.status < 300 && SCOPED_LOOKUPS.has(o.route);
      return !scopedEmpty || markers.some((m) => o.body.includes(m));
    });
    expect(describeFailures(failures)).toBe('');
    expect(withForeignIds.length).toBeGreaterThan(50);
  });

  it("leaves gym B's records unchanged", async () => {
    expect(await snapshotGym(t.prisma, world.b)).toEqual(before);
    const stillPending = await t.app.get(PendingActionStore).take(world.b.gymId, world.b.owner.userId, world.b.pendingActionId);
    expect(stillPending?.id).toBe(world.b.pendingActionId);
  });
});
