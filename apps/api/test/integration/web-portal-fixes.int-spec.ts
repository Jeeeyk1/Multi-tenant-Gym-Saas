import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, uniqueEmail, World } from './support/world';
import { api, gymLogin } from './support/http';

/** Fixes from the web portal QA round (BUG-0141 to BUG-0149): limits, phones, opening hours, expiry, search, leaderboard. */
describe('Web portal fixes', () => {
  let t: TestApp;
  let world: World;
  let owner: string;

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    owner = (await gymLogin(t.app, world.a.gymCode, world.a.owner.email)).accessToken;
  });
  afterAll(() => t.close());

  const gym = () => `/gyms/${world.a.gymId}`;
  const plan = { name: 'Monthly', type: 'MONTHLY', price: 1500, durationDays: 30 };

  describe('long text and large values answer 400 VALIDATION_FAILED, not 500', () => {
    it.each([
      ['a member name', () => api(t.app).post(`${gym()}/members`, { email: uniqueEmail('long'), fullName: 'n'.repeat(303), expiryDate: '2099-01-01' }, owner)],
      ['a plan name', () => api(t.app).post(`${gym()}/plans`, { ...plan, name: 'n'.repeat(303) }, owner)],
      ['a plan price', () => api(t.app).post(`${gym()}/plans`, { ...plan, price: 99_999_999_999 }, owner)],
      ['a plan duration', () => api(t.app).post(`${gym()}/plans`, { ...plan, durationDays: 99_999_999 }, owner)],
      ['an announcement title', () => api(t.app).post(`${gym()}/announcements`, { title: 't'.repeat(303), content: 'Hello' }, owner)],
      ['a Facebook link', () => api(t.app).patch(`${gym()}/profile`, { facebookUrl: `https://facebook.com/${'a'.repeat(600)}` }, owner)],
      ['a phone with letters', () => api(t.app).post(`${gym()}/members`, { email: uniqueEmail('phone'), fullName: 'Phone Letters', phone: 'abcdef', expiryDate: '2099-01-01' }, owner)],
      ['a gym phone with letters', () => api(t.app).patch(`${gym()}/profile`, { contactPhone: 'call us' }, owner)],
    ])('%s', async (_label, send) => {
      const res = await send();
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    });

    it('still saves a plan at the limits', async () => {
      const res = await api(t.app).post(`${gym()}/plans`, { ...plan, name: 'n'.repeat(100), price: 10_000_000, durationDays: 3660 }, owner);
      expect(res.status).toBe(201);
    });
  });

  describe('registering a member', () => {
    const isoDate = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

    it('refuses an expiry date in the past and saves nobody', async () => {
      const email = uniqueEmail('past-expiry');
      const res = await api(t.app).post(`${gym()}/members`, { email, fullName: 'Past Expiry', expiryDate: isoDate(-5) }, owner);
      expect(res.status).toBe(422);
      expect(res.body.code).toBe('INVALID_EXPIRY_DATE');
      expect(await t.prisma.user.findUnique({ where: { email } })).toBeNull();
    });

    it('registers a member whose expiry is in the future as ACTIVE', async () => {
      const res = await api(t.app).post(`${gym()}/members`, { email: uniqueEmail('future-expiry'), fullName: 'Future Expiry', expiryDate: isoDate(30) }, owner);
      expect(res.status).toBe(201);
      const member = await t.prisma.gymMember.findUnique({ where: { id: res.body.memberId } });
      expect(member?.status).toBe('ACTIVE');
    });
  });

  it('member search matches % and _ literally', async () => {
    const http = api(t.app);
    const registered = await http.post(`${gym()}/members`, { email: uniqueEmail('wildcard'), fullName: 'Snake_Case 100%', planId: world.a.planId }, owner);
    expect(registered.status).toBe(201);

    const search = async (text: string) => {
      const res = await http.get(`${gym()}/members?search=${encodeURIComponent(text)}`, owner);
      expect(res.status).toBe(200);
      return (res.body.data as { id: string }[]).map((m) => m.id);
    };

    expect(await search('_')).toEqual([registered.body.memberId]);
    expect(await search('%')).toEqual([registered.body.memberId]);
    expect(await search('e_c')).toEqual([registered.body.memberId]);
    expect(await search('Q%')).toEqual([]);
    expect(await search('\\')).toEqual([]);
  });

  it('opening hours come back as HH:MM, and saving them unchanged keeps them', async () => {
    const http = api(t.app);
    const week = [
      { dayOfWeek: 0, openTime: null, closeTime: null, isClosed: true },
      ...[1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, openTime: '00:00', closeTime: '23:59', isClosed: false })),
    ];
    expect((await http.patch(`${gym()}/schedules`, { schedules: week }, owner)).status).toBe(200);

    const detail = await http.get(`${gym()}/detail`, owner);
    expect(detail.status).toBe(200);
    expect(detail.body.schedules).toEqual(week);

    // What the form sends back when nothing was changed.
    expect((await http.patch(`${gym()}/schedules`, { schedules: detail.body.schedules }, owner)).status).toBe(200);
    expect((await http.get(`${gym()}/detail`, owner)).body.schedules).toEqual(week);

    const timestamp = await http.patch(`${gym()}/schedules`, { schedules: [{ dayOfWeek: 1, openTime: '1970-01-01T00:00:00.000Z', closeTime: '23:59', isClosed: false }] }, owner);
    expect(timestamp.status).toBe(400);
    expect(timestamp.body.code).toBe('VALIDATION_FAILED');

    const backwards = await http.patch(`${gym()}/schedules`, { schedules: [{ dayOfWeek: 1, openTime: '22:00', closeTime: '06:00', isClosed: false }] }, owner);
    expect(backwards.status).toBe(422);
    expect(backwards.body.code).toBe('INVALID_SCHEDULE_TIMES');
  });

  it('leaderboard config: a lift left out of the saved list is switched off, in this gym only', async () => {
    const http = api(t.app);
    const lift = world.a.leaderboardExerciseId;
    const isActive = async (gymId: string, exerciseId: string) =>
      (await t.prisma.gymLeaderboardExercise.findFirst({ where: { gymId, exerciseId } }))?.isActive;

    // The web portal sends only the enabled lifts; switching the last one off sends an empty list.
    expect((await http.put(`${gym()}/leaderboard/config`, { exercises: [] }, owner)).status).toBe(200);
    expect(await isActive(world.a.gymId, lift)).toBe(false);
    expect(await isActive(world.b.gymId, world.b.leaderboardExerciseId)).toBe(true);

    const config = await http.get(`${gym()}/leaderboard/config`, owner);
    expect(config.body).toEqual([expect.objectContaining({ isActive: false, exercise: expect.objectContaining({ id: lift }) })]);

    const enabled = await http.put(`${gym()}/leaderboard/config`, { exercises: [{ exerciseId: lift, isActive: true, displayOrder: 0 }] }, owner);
    expect(enabled.status).toBe(200);
    expect(await isActive(world.a.gymId, lift)).toBe(true);
  });
});
