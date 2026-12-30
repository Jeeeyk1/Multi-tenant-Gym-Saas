import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { api, gymLogin, PREFIX } from './support/http';
import { fillPath, gymRoutes, Route, routeKey } from './support/routes';
import { MemberStatus } from '../../src/common/enums';

/**
 * An expired membership is read-only (core-flows §13, BUG-0198), and the staff lists show the status a membership
 * has now (BUG-0200). Gym A's member1 is stored EXPIRED; gym B's member1 is still ACTIVE in the row but ended
 * yesterday in Manila, the expiry job not having run. The clock is set to 03:00 Manila, when the UTC date (the
 * server's date in production) is still the expiry date. Only Date is faked. Run the file with TZ=UTC as well.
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
const MEMBERSHIP_NOT_ACTIVE = 'MEMBERSHIP_NOT_ACTIVE';

const G = `${PREFIX}/gyms/:gymId`;

/**
 * Writes an expired membership may still make (core-flows §13): its account, profile, privacy and devices, safety
 * (report, block, unblock), leaving a channel or withdrawing a join request, and read markers. Check-out ends a
 * visit already under way. The sweep doesn't call these; the tests below do.
 */
const EXPIRED_ALLOWED = new Set([
  `POST ${G}/members/me/device-token`,
  `DELETE ${G}/members/me/device-token`,
  `PATCH ${G}/members/me/profile`,
  `PATCH ${G}/members/me/privacy`,
  `POST ${G}/members/me/delete-account`,
  `PATCH ${G}/members/:memberId/profile`,
  `POST ${G}/chat/messages/:messageId/report`,
  `POST ${G}/chat/blocks`,
  `DELETE ${G}/chat/blocks/:userId`,
  `POST ${G}/chat/rules/accept`,
  `POST ${G}/channels/:channelId/leave`,
  `DELETE ${G}/channels/:channelId/join-request`,
  `POST ${G}/conversations/:conversationId/read`,
  `POST ${G}/announcements/:id/read`,
  `POST ${G}/badges/my/seen`,
  `PATCH ${G}/checkins/:checkinId/checkout`,
]);

/**
 * Check-in keeps its own refusals, which the apps already explain (core-flows §7): MEMBER_NOT_ACTIVE for a stored
 * EXPIRED row, MEMBERSHIP_EXPIRED for an ACTIVE row past its date. Swept as a self check-in.
 */
const OWN_REFUSAL: Record<string, { body: object; codes: string[] }> = {
  [`POST ${G}/checkins`]: { body: { method: 'APP_SELF_CHECKIN' }, codes: ['MEMBER_NOT_ACTIVE', 'MEMBERSHIP_EXPIRED'] },
};

/** The member writes an expired membership is refused (403 MEMBERSHIP_NOT_ACTIVE), from @RequireActiveMembership. */
const MEMBER_WRITES = [
  `POST ${G}/workout-sessions`,
  `POST ${G}/workout-routines`,
  `PUT ${G}/workout-routines/:routineId`,
  `DELETE ${G}/workout-routines/:routineId`,
  `POST ${G}/deload-weeks`,
  `DELETE ${G}/deload-weeks/:weekStart`,
  `POST ${G}/members/:memberId/food-logs`,
  `PATCH ${G}/members/:memberId/food-logs/:logId`,
  `DELETE ${G}/members/:memberId/food-logs/:logId`,
  `POST ${G}/members/:memberId/weight-logs`,
  `POST ${G}/members/:memberId/fitness-plan`,
  `POST ${G}/members/:memberId/fitness-plan/weigh-ins`,
  `POST ${G}/members/:memberId/ai/exercise-instructions`,
  `POST ${G}/members/:memberId/ai/workout-suggestion`,
  `POST ${G}/members/:memberId/ai/workout-exercise-swap`,
  `POST ${G}/members/:memberId/ai/meal-suggestion`,
  `POST ${G}/members/:memberId/ai/food-photo`,
  `POST ${G}/members/:memberId/ai/analyse-meal`,
  `POST ${G}/members/:memberId/ai/coach/messages`,
  `PATCH ${G}/members/:memberId/ai/coach/conversations/:conversationId`,
  `DELETE ${G}/members/:memberId/ai/coach/conversations/:conversationId`,
  `POST ${G}/conversations/:conversationId/messages`,
  `POST ${G}/conversations/:conversationId/messages/:msgId/react`,
  `DELETE ${G}/conversations/:conversationId/messages/:msgId`,
  `POST ${G}/channels/:channelId/join`,
  `PATCH ${G}/badges/my/:badgeId`,
  `POST ${G}/leaderboard/photos`,
  `POST ${G}/leaderboard/submissions`,
];

/** What a member token gets from a staff-only route, before any membership check. */
const STAFF_ONLY_CODES = new Set(['PERMISSION_DENIED', 'MEMBER_ACCESS_DENIED', 'FORBIDDEN']);

/**
 * Staff routes whose permission check is in the use case, after the body is validated, so an empty body answers 400
 * to anyone. Not member writes; the cross-tenant sweep and their own specs cover who may call them.
 */
const STAFF_ONLY_AFTER_VALIDATION = new Set([
  `POST ${G}/channels`,
  `POST ${G}/profile/logo`,
  `PATCH ${G}/schedules`,
  `POST ${G}/staff`,
  `POST ${G}/staff/:staffId/roles`,
  `PUT ${G}/role-settings/:key`,
  `POST ${G}/plans`,
  `POST ${G}/members`,
  `POST ${G}/members/bulk-invite/validate`,
  `POST ${G}/members/bulk-invite`,
  `PUT ${G}/badges/ladders/:exerciseId`,
  `POST ${G}/badges/custom`,
  `POST ${G}/badges/milestone`,
  `POST ${G}/badges/award`,
  `POST ${G}/members/:memberId/renew`,
  `POST ${G}/announcements`,
  `POST ${G}/subscription/invoices/:invoiceId/pay`,
  `POST ${G}/exercises`,
  `PUT ${G}/leaderboard/config`,
  `PATCH ${G}/leaderboard/submissions/:submissionId/reject`,
  `POST ${G}/insights/query`,
  // The staff assistant's cancel: a no-op for an action that isn't the caller's (cross-tenant SCOPED_LOOKUPS).
  `POST ${G}/insights/actions/:actionId/cancel`,
]);

describe('Expired membership is read-only', () => {
  let t: TestApp;
  let world: World;
  let url: string;
  const tokens: Record<string, string> = {};
  const open: Socket[] = [];

  const fakeNow = lastThreeAmManila();
  // 19:00 UTC is 03:00 the next day in Manila: the UTC date is the expiry date, Manila is one day later.
  const expiredYesterday = fakeNow.toISOString().slice(0, 10);

  beforeAll(async () => {
    t = await createTestApp({ listen: true });
    world = await buildWorld(t.prisma);
    const { port } = t.app.getHttpServer().address() as AddressInfo;
    url = `http://127.0.0.1:${port}/chat`;
    jest.useFakeTimers({
      now: fakeNow,
      doNotFake: [
        'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
        'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval',
        'clearInterval', 'setTimeout', 'clearTimeout',
      ],
    });

    // Gym A: stored EXPIRED. Gym B: ACTIVE in the row, ended yesterday (Manila).
    await t.prisma.gymMember.update({
      where: { id: world.a.member1.memberId },
      data: { status: MemberStatus.EXPIRED, expiryDate: dateValue(expiredYesterday) },
    });
    await t.prisma.gymMember.update({
      where: { id: world.b.member1.memberId },
      data: { status: MemberStatus.ACTIVE, expiryDate: dateValue(expiredYesterday) },
    });
    // Gym A's staff member also trains there, and that membership expired too.
    await t.prisma.gymMember.create({
      data: {
        gymId: world.a.gymId,
        userId: world.a.staff.userId,
        membershipPlanId: world.a.planId,
        membershipNumber: `INT-${world.tag}-STAFFMBR`.toUpperCase(),
        status: MemberStatus.EXPIRED,
        qrCodeToken: `${world.tag}-staff-member-qr`.padEnd(64, '0'),
        expiryDate: dateValue(expiredYesterday),
        privacy: { create: {} },
      },
    });

    const expiredSession = await gymLogin(t.app, world.a.gymCode, world.a.member1.email);
    tokens.expiredA = expiredSession.accessToken;
    tokens.expiredARefresh = expiredSession.refreshToken;
    tokens.lapsedB = (await gymLogin(t.app, world.b.gymCode, world.b.member1.email)).accessToken;
    tokens.staffB = (await gymLogin(t.app, world.b.gymCode, world.b.staff.email)).accessToken;
    tokens.activeA = (await gymLogin(t.app, world.a.gymCode, world.a.member2.email)).accessToken;
    tokens.dualStaffA = (await gymLogin(t.app, world.a.gymCode, world.a.staff.email)).accessToken;
    tokens.ownerA = (await gymLogin(t.app, world.a.gymCode, world.a.owner.email)).accessToken;
  });
  afterEach(() => open.splice(0).forEach((s) => s.disconnect()));
  afterAll(async () => {
    jest.useRealTimers();
    await t.close();
  });

  const gymOf = (who: 'expiredA' | 'lapsedB') => (who === 'expiredA' ? world.a : world.b);

  it('runs at 03:00 Manila the day after the expiry date', () => {
    expect(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
      .toBe('03');
    expect(new Date().toISOString().slice(0, 10)).toBe(expiredYesterday);
  });

  it('the staff token of a member who also trains there carries the member role', async () => {
    const me = await api(t.app).get(`/gyms/${world.a.gymId}/members/me`, tokens.dualStaffA);
    expect(me.status).toBe(200);
    expect(me.body.status).toBe(MemberStatus.EXPIRED);
  });

  /** Resolves once the server accepted the socket (it stays connected past the auth check). */
  function connect(token: string): Promise<Socket> {
    const socket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
    open.push(socket);
    return new Promise((resolve, reject) => {
      socket.on('error', (err: { code?: string }) => reject(new Error(err.code ?? 'error')));
      socket.on('connect_error', reject);
      socket.on('connect', () => setTimeout(() => (socket.connected ? resolve(socket) : undefined), 150));
    });
  }
  const emit = (socket: Socket, event: string, payload: unknown) => socket.timeout(5000).emitWithAck(event, payload);

  /** A message in General by gym `g`'s member2, for others to react to, report or moderate. */
  async function messageByMember2(g: 'a' | 'b'): Promise<string> {
    const gym = world[g];
    const msg = await t.prisma.message.create({
      data: { conversationId: gym.generalConversationId, senderId: gym.member2.userId, content: `From member2 ${Math.random()}` },
    });
    return msg.id;
  }

  describe.each(['expiredA', 'lapsedB'] as const)('%s', (who) => {
    const refused = (res: { status: number; body: { code?: string } }) => {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe(MEMBERSHIP_NOT_ACTIVE);
    };

    it('still reads its own data, membership and renewal history', async () => {
      const gym = gymOf(who);
      const http = api(t.app);
      const g = `/gyms/${gym.gymId}`;
      const me = await http.get(`${g}/members/me`, tokens[who]);
      expect(me.status).toBe(200);
      expect(me.body.status).toBe(MemberStatus.EXPIRED);
      for (const path of [
        `${g}/members/me/renewals`,
        `${g}/members/me/profile`,
        `${g}/workout-sessions`,
        `${g}/workout-routines`,
        `${g}/members/${gym.member1.memberId}/food-logs`,
        `${g}/conversations/${gym.generalConversationId}/messages`,
        `${g}/badges/my`,
        `${g}/leaderboard`,
        `${g}/announcements`,
        `${g}/checkins/me`,
      ]) {
        const res = await http.get(path, tokens[who]);
        expect(`${path} → ${res.status}`).toBe(`${path} → 200`);
      }
    });

    it('still changes privacy and devices, marks things read, and uses the safety tools', async () => {
      const gym = gymOf(who);
      const http = api(t.app);
      const g = `/gyms/${gym.gymId}`;
      const token = tokens[who];
      expect((await http.patch(`${g}/members/me/privacy`, { hideFromMemberList: true }, token)).status).toBe(200);
      const device = `ExponentPushToken[${who}-${world.tag}]`;
      expect((await http.post(`${g}/members/me/device-token`, { token: device, platform: 'ios' }, token)).status).toBeLessThan(300);
      expect((await http.delete(`${g}/members/me/device-token`, token).send({ token: device })).status).toBeLessThan(300);
      expect((await http.post(`${g}/conversations/${gym.generalConversationId}/read`, {}, token)).status).toBe(200);
      expect((await http.post(`${g}/badges/my/seen`, { badgeIds: [gym.memberBadgeId] }, token)).status).toBeLessThan(300);
      expect((await http.post(`${g}/announcements/${gym.announcementId}/read`, {}, token)).status).toBeLessThan(300);

      const other = await messageByMember2(who === 'expiredA' ? 'a' : 'b');
      expect((await http.post(`${g}/chat/messages/${other}/report`, { reason: 'SPAM' }, token)).status).toBeLessThan(300);
      expect((await http.post(`${g}/chat/blocks`, { userId: gym.member2.userId }, token)).status).toBeLessThan(300);
      expect((await http.delete(`${g}/chat/blocks/${gym.member2.userId}`, token)).status).toBeLessThan(300);
      // Leaving the channel they're in (member1 is in it in the fixtures).
      expect((await http.post(`${g}/channels/${gym.channelId}/leave`, {}, token)).status).toBeLessThan(300);
    });

    it('refuses workouts, meals (Quick add too), weigh-ins, PRs, badges and chat writes, and writes nothing', async () => {
      const gym = gymOf(who);
      const http = api(t.app);
      const g = `/gyms/${gym.gymId}`;
      const token = tokens[who];
      const memberId = gym.member1.memberId;
      const before = {
        sessions: await t.prisma.workoutSession.count({ where: { memberId } }),
        meals: await t.prisma.memberFoodLog.count({ where: { memberId } }),
        weights: await t.prisma.memberWeightLog.count({ where: { memberId } }),
        reactions: await t.prisma.messageReaction.count({ where: { userId: gym.member1.userId } }),
      };

      refused(await http.post(`${g}/workout-sessions`, {
        workoutType: 'strength',
        startedAt: new Date(Date.now() - 3_600_000).toISOString(),
        endedAt: new Date().toISOString(),
        durationMinutes: 60,
      }, token));
      refused(await http.put(`${g}/workout-routines/${gym.routineId}`, { name: 'Renamed', exercises: [{ exerciseId: gym.libraryExerciseId }] }, token));
      refused(await http.delete(`${g}/workout-routines/${gym.routineId}`, token));
      refused(await http.post(`${g}/members/${memberId}/food-logs`, { description: 'Quick add', calories: 300 }, token));
      refused(await http.patch(`${g}/members/${memberId}/food-logs/${gym.foodLogId}`, { calories: 500 }, token));
      refused(await http.delete(`${g}/members/${memberId}/food-logs/${gym.foodLogId}`, token));
      refused(await http.post(`${g}/members/${memberId}/weight-logs`, { weightKg: 79 }, token));
      refused(await http.post(`${g}/members/${memberId}/fitness-plan/weigh-ins`, { weightKg: 79 }, token));
      refused(await http.patch(`${g}/badges/my/${gym.memberBadgeId}`, { equipped: true }, token));
      refused(await http.post(`${g}/leaderboard/submissions`, {
        exerciseId: gym.leaderboardExerciseId,
        weightKg: 90,
        reps: 3,
        photoUrl: 'https://res.cloudinary.com/integration-tests/image/upload/leaderboard/x.jpg',
      }, token));

      const other = await messageByMember2(who === 'expiredA' ? 'a' : 'b');
      const conv = `${g}/conversations/${gym.generalConversationId}`;
      refused(await http.post(`${conv}/messages`, { content: 'hi' }, token));
      refused(await http.post(`${conv}/messages/${other}/react`, { emoji: '👍' }, token));
      refused(await http.delete(`${conv}/messages/${gym.messageId}`, token));
      refused(await http.post(`${g}/channels/${gym.channelId}/join`, {}, token));

      expect({
        sessions: await t.prisma.workoutSession.count({ where: { memberId } }),
        meals: await t.prisma.memberFoodLog.count({ where: { memberId } }),
        weights: await t.prisma.memberWeightLog.count({ where: { memberId } }),
        reactions: await t.prisma.messageReaction.count({ where: { userId: gym.member1.userId } }),
      }).toEqual(before);
      const own = await t.prisma.message.findUniqueOrThrow({ where: { id: gym.messageId }, select: { isDeleted: true } });
      expect(own.isDeleted).toBe(false);
    });

    it('over the chat socket: refuses send, react and delete; still joins rooms and marks read', async () => {
      const gym = gymOf(who);
      const socket = await connect(tokens[who]);
      const conversationId = gym.generalConversationId;
      const other = await messageByMember2(who === 'expiredA' ? 'a' : 'b');
      await expect(emit(socket, 'join', { conversationId })).resolves.toEqual({ ok: true });
      await expect(emit(socket, 'message.send', { conversationId, content: 'hi' })).resolves.toMatchObject({ error: MEMBERSHIP_NOT_ACTIVE });
      await expect(emit(socket, 'message.react', { conversationId, messageId: other, emoji: '👍' })).resolves.toMatchObject({ error: MEMBERSHIP_NOT_ACTIVE });
      await expect(emit(socket, 'message.delete', { conversationId, messageId: gym.messageId })).resolves.toMatchObject({ error: MEMBERSHIP_NOT_ACTIVE });
      await expect(emit(socket, 'conversation.read', { conversationId })).resolves.toMatchObject({ ok: true });
      expect(await t.prisma.messageReaction.count({ where: { messageId: other } })).toBe(0);
    });
  });

  it('still refreshes its session', async () => {
    const res = await api(t.app).post('/auth/refresh', { refreshToken: tokens.expiredARefresh });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
  });

  it('an active member of the same gym is not affected', async () => {
    const g = `/gyms/${world.a.gymId}`;
    const http = api(t.app);
    const meal = await http.post(`${g}/members/${world.a.member2.memberId}/food-logs`, { description: 'Quick add', calories: 300 }, tokens.activeA);
    expect(meal.status).toBe(201);
    const react = await http.post(
      `${g}/conversations/${world.a.generalConversationId}/messages/${world.a.messageId}/react`, { emoji: '👍' }, tokens.activeA,
    );
    expect(react.status).toBe(200);
    const socket = await connect(tokens.activeA);
    await expect(emit(socket, 'message.send', { conversationId: world.a.generalConversationId, content: 'still here' }))
      .resolves.toMatchObject({ ok: true });
  });

  describe('staff whose own membership expired', () => {
    const g = () => `/gyms/${world.a.gymId}`;

    it('keep their staff abilities', async () => {
      const http = api(t.app);
      // Checking a member in, moderating chat (REST and socket). A member's weight is theirs only, for any staff.
      const weighIn = await http.post(`${g()}/members/${world.a.member2.memberId}/weight-logs`, { weightKg: 70 }, tokens.dualStaffA);
      expect([weighIn.status, weighIn.body.code]).toEqual([403, 'MEMBER_ACCESS_DENIED']);
      expect((await http.post(`${g()}/checkins`, { method: 'MANUAL_STAFF', memberId: world.a.member2.memberId }, tokens.dualStaffA)).status).toBe(201);
      const byMember2 = await messageByMember2('a');
      expect((await http.delete(`${g()}/conversations/${world.a.generalConversationId}/messages/${byMember2}`, tokens.dualStaffA)).status).toBe(200);
      const socket = await connect(tokens.dualStaffA);
      const another = await messageByMember2('a');
      await expect(emit(socket, 'message.delete', { conversationId: world.a.generalConversationId, messageId: another }))
        .resolves.toEqual({ ok: true });
      // Staff lists and the owner's tools are untouched.
      expect((await http.get(`${g()}/members`, tokens.dualStaffA)).status).toBe(200);
      expect((await http.post(`${g()}/announcements`, { title: 'Holiday hours', content: 'Closed on the 25th' }, tokens.ownerA)).status).toBe(201);
    });

    it('are refused the member side: their own workouts, meals and weigh-ins, and posting or reacting in chat', async () => {
      const http = api(t.app);
      const me = await t.prisma.gymMember.findFirstOrThrow({ where: { gymId: world.a.gymId, userId: world.a.staff.userId } });
      const own = await http.post(`${g()}/workout-sessions`, {
        workoutType: 'strength',
        startedAt: new Date(Date.now() - 3_600_000).toISOString(),
        endedAt: new Date().toISOString(),
        durationMinutes: 60,
      }, tokens.dualStaffA);
      expect([own.status, own.body.code]).toEqual([403, MEMBERSHIP_NOT_ACTIVE]);
      const meal = await http.post(`${g()}/members/${me.id}/food-logs`, { description: 'Quick add', calories: 300 }, tokens.dualStaffA);
      expect([meal.status, meal.body.code]).toEqual([403, MEMBERSHIP_NOT_ACTIVE]);
      const weight = await http.post(`${g()}/members/${me.id}/weight-logs`, { weightKg: 70 }, tokens.dualStaffA);
      expect([weight.status, weight.body.code]).toEqual([403, MEMBERSHIP_NOT_ACTIVE]);
      const react = await http.post(
        `${g()}/conversations/${world.a.generalConversationId}/messages/${world.a.messageId}/react`, { emoji: '🔥' }, tokens.dualStaffA,
      );
      expect([react.status, react.body.code]).toEqual([403, MEMBERSHIP_NOT_ACTIVE]);
    });
  });

  describe('staff lists show the status a membership has now (BUG-0200)', () => {
    const ids = (res: { body: { data: { id: string }[] } }) => res.body.data.map((m) => m.id);

    it('the member list reports the lapsed row as EXPIRED, and the status filter agrees', async () => {
      const http = api(t.app);
      const g = `/gyms/${world.b.gymId}/members`;
      const lapsed = world.b.member1.memberId;

      const all = await http.get(`${g}?limit=100`, tokens.staffB);
      expect(all.status).toBe(200);
      expect(all.body.data.find((m: { id: string }) => m.id === lapsed).status).toBe(MemberStatus.EXPIRED);

      const active = await http.get(`${g}?status=ACTIVE&limit=100`, tokens.staffB);
      expect(ids(active)).not.toContain(lapsed);
      expect(ids(active)).toContain(world.b.member2.memberId);
      expect(active.body.meta.total).toBe(active.body.data.length);

      const expired = await http.get(`${g}?status=EXPIRED&limit=100`, tokens.staffB);
      expect(ids(expired)).toEqual([lapsed]);
      expect(expired.body.meta.total).toBe(1);

      // The check-in dialog's search (a name search on the same list).
      const search = await http.get(`${g}?page=1&limit=50&search=${encodeURIComponent('member1')}`, tokens.staffB);
      expect(search.body.data.map((m: { status: string }) => m.status)).toEqual([MemberStatus.EXPIRED]);
    });

    it('renewals due reports the lapsed row as EXPIRED', async () => {
      const res = await api(t.app).get(`/gyms/${world.b.gymId}/members/renewals-due`, tokens.staffB);
      expect(res.status).toBe(200);
      const row = res.body.data.find((m: { id: string }) => m.id === world.b.member1.memberId);
      expect(row).toMatchObject({ status: MemberStatus.EXPIRED, expiryDate: expiredYesterday });
    });
  });

  describe('route sweep', () => {
    interface Outcome { route: string; status: number; code?: string }

    async function sweep(who: 'expiredA' | 'lapsedB'): Promise<Outcome[]> {
      const gym = gymOf(who);
      const writes = gymRoutes(t.app).filter(
        (r: Route) =>
          r.method !== 'GET' && !EXPIRED_ALLOWED.has(routeKey(r)) && !STAFF_ONLY_AFTER_VALIDATION.has(routeKey(r)),
      );
      const outcomes: Outcome[] = [];
      for (const route of writes) {
        const body = OWN_REFUSAL[routeKey(route)]?.body ?? {};
        const res = await api(t.app).call(route.method, fillPath(route.path, gym, gym, world), tokens[who], body);
        outcomes.push({ route: routeKey(route), status: res.status, code: res.body?.code });
      }
      return outcomes;
    }

    /**
     * Every member write route refuses an expired membership. A write route is new to this list when it answers
     * anything but 403 MEMBERSHIP_NOT_ACTIVE (or a staff-only refusal): give it @RequireActiveMembership(), or add it
     * to EXPIRED_ALLOWED (or STAFF_ONLY_AFTER_VALIDATION) with the reason. The guard runs before validation, so no
     * request bodies are needed.
     */
    it.each(['expiredA', 'lapsedB'] as const)('refuses every member write route to %s', async (who) => {
      const outcomes = await sweep(who);
      expect(outcomes.length).toBeGreaterThan(40);
      const failures = outcomes.filter((o) => {
        const own = OWN_REFUSAL[o.route];
        if (own) return !(o.status === 403 && own.codes.includes(o.code ?? ''));
        return !(o.status === 403 && (o.code === MEMBERSHIP_NOT_ACTIVE || STAFF_ONLY_CODES.has(o.code ?? '')));
      });
      expect(failures.map((f) => `${f.route} → ${f.status} ${f.code ?? ''}`).join('\n')).toBe('');
      // The member write routes the sweep found, so a change in the guard's reach shows up here.
      expect(outcomes.filter((o) => o.code === MEMBERSHIP_NOT_ACTIVE).map((o) => o.route).sort()).toEqual(
        [...MEMBER_WRITES].sort(),
      );
    });
  });
});
