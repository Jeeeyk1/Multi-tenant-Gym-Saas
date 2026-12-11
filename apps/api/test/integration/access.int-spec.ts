import { SubscriptionStatus } from '../../src/common/enums';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { api, gymLogin, orgLogin, PREFIX } from './support/http';
import { fillPath, gymRoutes, routeKey } from './support/routes';
import { sampleBody } from './support/sample-bodies';

describe('Roles and subscription lock', () => {
  let t: TestApp;
  let world: World;
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    tokens.member = (await gymLogin(t.app, world.a.gymCode, world.a.member1.email)).accessToken;
    tokens.trainer = (await gymLogin(t.app, world.a.gymCode, world.a.trainer.email)).accessToken;
    tokens.staff = (await gymLogin(t.app, world.a.gymCode, world.a.staff.email)).accessToken;
    tokens.ownerB = (await gymLogin(t.app, world.b.gymCode, world.b.owner.email)).accessToken;
    tokens.orgOwnerB = (await orgLogin(t.app, world.b.orgSlug, world.b.owner.email)).accessToken;
  });
  afterAll(() => t.close());

  describe('permissions', () => {
    const gym = () => `/gyms/${world.a.gymId}`;

    it.each<[string, string, object | undefined]>([
      ['GET', '/members', undefined],
      ['GET', '/members/expiring', undefined],
      ['POST', '/staff', { email: 'x@example.com', fullName: 'X Person' }],
      ['GET', '/staff', undefined],
      ['GET', '/reports/checkins-trend', undefined],
      ['GET', '/subscription', undefined],
      ['GET', '/renewals', undefined],
      ['GET', '/checkins', undefined],
      ['GET', '/chat/reports', undefined],
      ['POST', '/channels', { name: 'Member channel' }],
      ['GET', '/insights/usage', undefined],
    ])("refuses a member's token on staff routes: %s %s", async (method, path, body) => {
      const res = await api(t.app).call(method, `${PREFIX}${gym()}${path}`, tokens.member, body);
      expect(res.status).toBe(403);
    });

    it("lets a member submit their own PR, which waits for review, but not someone else's", async () => {
      const http = api(t.app);
      const pr = {
        exerciseId: world.a.leaderboardExerciseId,
        weightKg: 80,
        reps: 5,
        // Uploaded by this member (POST leaderboard/photos puts it in their own folder).
        photoUrl: `https://res.cloudinary.com/integration-tests/image/upload/gyms/${world.a.gymId}/leaderboard/${world.a.member1.userId}/me.jpg`,
      };
      const own = await http.post(`${gym()}/leaderboard/submissions`, pr, tokens.member);
      expect(own.status).toBe(201);
      expect(own.body).toMatchObject({ status: 'PENDING', submissionType: 'SELF' });
      const saved = await t.prisma.memberPrSubmission.findUniqueOrThrow({ where: { id: own.body.id } });
      expect(saved.memberId).toBe(world.a.member1.memberId);

      const forOther = await http.post(`${gym()}/leaderboard/submissions`, { ...pr, memberId: world.a.member2.memberId }, tokens.member);
      expect(forOther.status).toBe(403);
      expect(await t.prisma.memberPrSubmission.count({ where: { memberId: world.a.member2.memberId } })).toBe(0);
    });

    it('does not let a trainer create channels', async () => {
      const res = await api(t.app).post(`${gym()}/channels`, { name: 'Trainer channel' }, tokens.trainer);
      expect(res.status).toBe(403);
    });

    it('does not let a trainer use the assistant or see reports', async () => {
      const http = api(t.app);
      expect((await http.get(`${gym()}/insights/usage`, tokens.trainer)).status).toBe(403);
      expect((await http.post(`${gym()}/insights/query`, { message: 'Revenue this month?' }, tokens.trainer)).status).toBe(403);
      expect((await http.get(`${gym()}/reports/checkins-trend`, tokens.trainer)).status).toBe(403);
    });

    it('does not let staff see reports, billing or manage staff', async () => {
      const http = api(t.app);
      expect((await http.get(`${gym()}/reports/checkins-trend`, tokens.staff)).status).toBe(403);
      expect((await http.get(`${gym()}/subscription`, tokens.staff)).status).toBe(403);
      expect((await http.post(`${gym()}/staff`, { email: 'y@example.com', fullName: 'Y Person' }, tokens.staff)).status).toBe(403);
    });
  });

  describe('subscription lock', () => {
    beforeAll(async () => {
      await t.prisma.subscription.update({
        where: { id: world.b.subscriptionId },
        data: { status: SubscriptionStatus.SUSPENDED },
      });
      await t.redis.getClient().del(`sub:status:${world.b.gymId}`); // the guard caches the status for 30 s
    });

    it('answers 402 on every gym route except billing', async () => {
      const routes = gymRoutes(t.app).filter((r) => !r.path.includes('/gyms/:gymId/subscription'));
      const wrong: string[] = [];
      for (const route of routes) {
        const path = fillPath(route.path, world.b, world.b, world);
        const res = await api(t.app).call(route.method, path, tokens.ownerB, sampleBody(route, world.b, world));
        if (res.status !== 402) wrong.push(`${routeKey(route)} → ${res.status}`);
      }
      expect(wrong.join('\n')).toBe('');
    });

    it("answers 402 to the organisation owner on the locked gym's routes too", async () => {
      const routes = gymRoutes(t.app).filter((r) => !r.path.includes('/gyms/:gymId/subscription'));
      const wrong: string[] = [];
      for (const route of routes) {
        const path = fillPath(route.path, world.b, world.b, world);
        const res = await api(t.app).call(route.method, path, tokens.orgOwnerB, sampleBody(route, world.b, world));
        if (res.status !== 402) wrong.push(`${routeKey(route)} → ${res.status}`);
      }
      expect(wrong.join('\n')).toBe('');

      // The billing routes stay open to them.
      expect((await api(t.app).get(`/gyms/${world.b.gymId}/subscription`, tokens.orgOwnerB)).status).toBe(200);
    });

    it('still serves the billing routes, so the owner can pay', async () => {
      const http = api(t.app);
      const sub = await http.get(`/gyms/${world.b.gymId}/subscription`, tokens.ownerB);
      expect(sub.status).toBe(200);
      const paid = await http.post(
        `/gyms/${world.b.gymId}/subscription/invoices/${world.b.invoiceId}/pay`,
        { reference: 'GCASH-123456' },
        tokens.ownerB,
      );
      expect(paid.status).toBeLessThan(300);
    });
  });
});
