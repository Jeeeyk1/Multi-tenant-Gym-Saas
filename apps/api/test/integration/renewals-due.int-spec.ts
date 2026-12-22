import { randomBytes } from 'node:crypto';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, uniqueEmail, World } from './support/world';
import { api, gymLogin } from './support/http';
import { MemberStatus, RenewalDueRange } from '../../src/common/enums';
import { addDays, localDate } from '../../src/common/time/local-date';

/** The renewals work queue and the member hub's lists: due memberships, one member's check-ins and renewals. */
describe('Renewals due and the member hub', () => {
  let t: TestApp;
  let world: World;
  let staff: string;
  let trainer: string;
  let today: string;
  const due: Record<string, string> = {};

  /** A member of gym A whose expiry is `offset` days from the gym's today. */
  async function memberExpiring(label: string, offset: number, status: MemberStatus) {
    const user = await t.prisma.user.create({ data: { email: uniqueEmail(label), fullName: `${label} ${world.tag}` } });
    const member = await t.prisma.gymMember.create({
      data: {
        gymId: world.a.gymId,
        userId: user.id,
        membershipPlanId: world.a.planId,
        membershipNumber: `DUE-${world.tag}-${label}`.toUpperCase(),
        status,
        qrCodeToken: randomBytes(32).toString('hex'),
        expiryDate: new Date(`${addDays(today, offset)}T00:00:00Z`),
      },
    });
    due[label] = member.id;
  }

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    staff = (await gymLogin(t.app, world.a.gymCode, world.a.staff.email)).accessToken;
    trainer = (await gymLogin(t.app, world.a.gymCode, world.a.trainer.email)).accessToken;
    const gym = await t.prisma.gym.findUniqueOrThrow({ where: { id: world.a.gymId }, select: { timezone: true } });
    today = localDate(new Date(), gym.timezone);

    await memberExpiring('today', 0, MemberStatus.ACTIVE);
    await memberExpiring('in6', 6, MemberStatus.ACTIVE);
    await memberExpiring('in10', 10, MemberStatus.ACTIVE);
    await memberExpiring('in20', 20, MemberStatus.ACTIVE);
    await memberExpiring('ago5', -5, MemberStatus.EXPIRED);
    // The nightly job hasn't marked this one EXPIRED yet; it is still due.
    await memberExpiring('ago1active', -1, MemberStatus.ACTIVE);
    await memberExpiring('ago40', -40, MemberStatus.EXPIRED);
    await memberExpiring('suspended', 3, MemberStatus.SUSPENDED);
  });
  afterAll(() => t.close());

  const gym = () => `/gyms/${world.a.gymId}`;
  const dueIds = async (range?: RenewalDueRange) => {
    const res = await api(t.app).get(`${gym()}/members/renewals-due${range ? `?range=${range}` : ''}`, staff);
    expect(res.status).toBe(200);
    return (res.body.data as { id: string }[]).map((m) => m.id);
  };

  describe('GET members/renewals-due', () => {
    it('lists the next 14 days and the last 30, soonest expiry first, without suspended members', async () => {
      expect(await dueIds()).toEqual([due.ago5, due.ago1active, due.today, due.in6, due.in10]);
    });

    it('narrows to the next 7 days, the dashboard count', async () => {
      expect(await dueIds(RenewalDueRange.NEXT_7_DAYS)).toEqual([due.today, due.in6]);
      const card = await api(t.app).get(`${gym()}/members/expiring?days=7`, staff);
      expect(card.body.expiringSoon).toBe(2);
    });

    it('narrows to the expired ones', async () => {
      expect(await dueIds(RenewalDueRange.EXPIRED)).toEqual([due.ago5, due.ago1active]);
    });

    it('carries the plan, the gym-local expiry date and the last visit', async () => {
      await t.prisma.checkIn.create({
        data: {
          gymId: world.a.gymId,
          memberId: due.in6,
          method: 'MANUAL_STAFF',
          checkedInAt: new Date(Date.now() - 86_400_000),
          checkedOutAt: new Date(Date.now() - 86_400_000 + 3_600_000),
        },
      });
      const res = await api(t.app).get(`${gym()}/members/renewals-due?range=${RenewalDueRange.NEXT_7_DAYS}`, staff);
      expect(res.body.today).toBe(today);
      expect(res.body.meta).toMatchObject({ total: 2, page: 1 });
      const row = res.body.data.find((m: { id: string }) => m.id === due.in6);
      expect(row).toMatchObject({ expiryDate: addDays(today, 6), membershipPlan: { id: world.a.planId, durationDays: 30 } });
      expect(row.lastCheckInAt).not.toBeNull();
      expect(res.body.data.find((m: { id: string }) => m.id === due.today).lastCheckInAt).toBeNull();
    });

    it('pages', async () => {
      const res = await api(t.app).get(`${gym()}/members/renewals-due?limit=2&page=2`, staff);
      expect((res.body.data as { id: string }[]).map((m) => m.id)).toEqual([due.today, due.in6]);
      expect(res.body.meta).toEqual({ total: 5, page: 2, limit: 2, totalPages: 3 });
    });

    it('refuses an unknown range and a trainer (no members.details)', async () => {
      expect((await api(t.app).get(`${gym()}/members/renewals-due?range=SOON`, staff)).status).toBe(400);
      const res = await api(t.app).get(`${gym()}/members/renewals-due`, trainer);
      expect(res.status).toBe(403);
    });
  });

  describe("one member's check-ins and renewals", () => {
    it("lists only that member's check-ins", async () => {
      const res = await api(t.app).get(`${gym()}/checkins?memberId=${world.a.member1.memberId}&limit=10`, staff);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data.every((c: { member: { id: string } }) => c.member.id === world.a.member1.memberId)).toBe(true);
    });

    it("finds nothing for another gym's member", async () => {
      const res = await api(t.app).get(`${gym()}/checkins?memberId=${world.b.member1.memberId}`, staff);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta.total).toBe(0);
    });

    it('refuses a malformed member id', async () => {
      expect((await api(t.app).get(`${gym()}/checkins?memberId=not-an-id`, staff)).status).toBe(400);
    });

    it('caps renewal history at the limit, newest first', async () => {
      const renew = () =>
        api(t.app).post(`${gym()}/members/${world.a.member2.memberId}/renew`, { amountPaid: 1500 }, staff);
      expect((await renew()).status).toBe(201);
      expect((await renew()).status).toBe(201);

      const res = await api(t.app).get(`${gym()}/members/${world.a.member2.memberId}/renewals?limit=1`, staff);
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      const all = await api(t.app).get(`${gym()}/members/${world.a.member2.memberId}/renewals`, staff);
      expect(all.body).toHaveLength(2);
      expect(res.body[0].id).toBe(all.body[0].id);
    });
  });
});
