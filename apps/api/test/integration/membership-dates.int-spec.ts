import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { api, gymLogin, orgLogin } from './support/http';
import { MembershipExpiryJob } from '../../src/cron/jobs/membership-expiry.job';
import { MemberStatus } from '../../src/common/enums';

/**
 * Membership dates are the gym's calendar days (BUG-0197, BUG-0195). The clock is set to 03:00 Manila: the gym's
 * date is a day after the expiry date while the UTC date (the server's date in production) is still the expiry date.
 * Only Date is faked; timers, sockets and the database run for real. Run the file with TZ=UTC as well as without.
 */
const DAY_MS = 86_400_000;

/** The latest 03:00 Manila (19:00 UTC) before the real now, so tokens issued under the fake clock are still valid. */
function lastThreeAmManila(): Date {
  const now = Date.now();
  const today1900 = new Date(now);
  today1900.setUTCHours(19, 0, 0, 0);
  return today1900.getTime() <= now ? today1900 : new Date(today1900.getTime() - DAY_MS);
}

const dateValue = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('Membership dates in the gym timezone', () => {
  let t: TestApp;
  let world: World;
  let staff: string;
  let memberToken: string;

  const fakeNow = lastThreeAmManila();
  // 19:00 UTC is 03:00 the next day in Manila: the UTC date is the expiry date, Manila is one day later.
  const expiredYesterday = fakeNow.toISOString().slice(0, 10);
  const manilaToday = new Date(fakeNow.getTime() + DAY_MS).toISOString().slice(0, 10);

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    jest.useFakeTimers({
      now: fakeNow,
      doNotFake: [
        'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
        'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval',
        'clearInterval', 'setTimeout', 'clearTimeout',
      ],
    });
    staff = (await gymLogin(t.app, world.a.gymCode, world.a.staff.email)).accessToken;
    // member1's membership ended yesterday (Manila) and the nightly job hasn't run: still ACTIVE in the row.
    await t.prisma.gymMember.update({
      where: { id: world.a.member1.memberId },
      data: { status: MemberStatus.ACTIVE, expiryDate: dateValue(expiredYesterday) },
    });
    // member2's membership ends today (Manila).
    await t.prisma.gymMember.update({
      where: { id: world.a.member2.memberId },
      data: { status: MemberStatus.ACTIVE, expiryDate: dateValue(manilaToday) },
    });
    memberToken = (await gymLogin(t.app, world.a.gymCode, world.a.member1.email)).accessToken;
  });
  afterAll(async () => {
    jest.useRealTimers();
    await t.close();
  });

  it('runs at 03:00 Manila the day after the expiry date', () => {
    expect(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
      .toBe('03');
    expect(new Date().toISOString().slice(0, 10)).toBe(expiredYesterday);
  });

  it('refuses the check-in of a membership that ended yesterday, and allows one that ends today', async () => {
    const refused = await api(t.app).post(
      `/gyms/${world.a.gymId}/checkins`, { method: 'MANUAL_STAFF', memberId: world.a.member1.memberId }, staff,
    );
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('MEMBERSHIP_EXPIRED');

    const allowed = await api(t.app).post(
      `/gyms/${world.a.gymId}/checkins`, { method: 'MANUAL_STAFF', memberId: world.a.member2.memberId }, staff,
    );
    expect(allowed.status).toBe(201);
  });

  it("reports the member's own membership as EXPIRED, and the same to staff", async () => {
    const me = await api(t.app).get(`/gyms/${world.a.gymId}/members/me`, memberToken);
    expect(me.status).toBe(200);
    expect(me.body.status).toBe(MemberStatus.EXPIRED);

    const detail = await api(t.app).get(`/gyms/${world.a.gymId}/members/${world.a.member1.memberId}`, staff);
    expect(detail.status).toBe(200);
    expect(detail.body.status).toBe(MemberStatus.EXPIRED);
  });

  it('refuses chat and the AI coach for the expired membership', async () => {
    const chat = await api(t.app).post(
      `/gyms/${world.a.gymId}/conversations/${world.a.generalConversationId}/messages`, { content: 'hi' }, memberToken,
    );
    expect(chat.status).toBe(403);
    expect(chat.body.code).toBe('MEMBERSHIP_NOT_ACTIVE');

    const coach = await api(t.app).post(
      `/gyms/${world.a.gymId}/members/${world.a.member1.memberId}/ai/coach/messages`, { message: 'hi' }, memberToken,
    );
    expect(coach.status).toBe(403);
    expect(coach.body.code).toBe('MEMBERSHIP_NOT_ACTIVE');
  });

  it("the expiry job expires by each gym's own date", async () => {
    // Gym B is in New York, where it is still 14:00 on the expiry date.
    await t.prisma.gym.update({ where: { id: world.b.gymId }, data: { timezone: 'America/New_York' } });
    await t.prisma.gymMember.update({
      where: { id: world.b.member1.memberId },
      data: { status: MemberStatus.ACTIVE, expiryDate: dateValue(expiredYesterday) },
    });

    await t.app.get(MembershipExpiryJob).expire(new Date());

    const status = async (id: string) =>
      (await t.prisma.gymMember.findUniqueOrThrow({ where: { id }, select: { status: true } })).status;
    expect(await status(world.a.member1.memberId)).toBe(MemberStatus.EXPIRED);
    expect(await status(world.a.member2.memberId)).toBe(MemberStatus.ACTIVE);
    expect(await status(world.b.member1.memberId)).toBe(MemberStatus.ACTIVE);
  });

  it("skips a gym whose stored timezone can't be read, and still expires the other gyms", async () => {
    // Gym B holds a value the API no longer accepts; it must not fail the statement for gym A.
    await t.prisma.gym.update({ where: { id: world.b.gymId }, data: { timezone: 'Garbage' } });
    await t.prisma.gymMember.update({
      where: { id: world.a.member1.memberId },
      data: { status: MemberStatus.ACTIVE, expiryDate: dateValue(expiredYesterday) },
    });
    await t.prisma.gymMember.update({
      where: { id: world.b.member1.memberId },
      data: { status: MemberStatus.ACTIVE, expiryDate: dateValue(expiredYesterday) },
    });

    await expect(t.app.get(MembershipExpiryJob).expire(new Date())).resolves.toBeGreaterThanOrEqual(1);

    const status = async (id: string) =>
      (await t.prisma.gymMember.findUniqueOrThrow({ where: { id }, select: { status: true } })).status;
    expect(await status(world.a.member1.memberId)).toBe(MemberStatus.EXPIRED);
    expect(await status(world.b.member1.memberId)).toBe(MemberStatus.ACTIVE);
    await t.prisma.gym.update({ where: { id: world.b.gymId }, data: { timezone: 'Asia/Manila' } });
  });

  it('refuses a gym created with a timezone that is not an IANA name', async () => {
    const { accessToken } = await orgLogin(t.app, world.a.orgSlug, world.a.owner.email);
    const res = await api(t.app).post('/gyms', { name: 'QA Bad Zone', timezone: 'UTC+8' }, accessToken);
    expect([res.status, res.body.code]).toEqual([400, 'VALIDATION_FAILED']);
    expect(await t.prisma.gym.count({ where: { name: 'QA Bad Zone' } })).toBe(0);
  });
});
