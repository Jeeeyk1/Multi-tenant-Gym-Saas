import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { api, gymLogin } from './support/http';
import { fakeLlm } from './support/fakes';
import { NotificationsRepository } from '../../src/modules/notifications/infrastructure/persistence/notifications.repository';
import type { LlmContent, LlmResult } from '../../src/modules/ai-insights/domain/llm.types';

/**
 * The staff assistant's dates and the push de-duplication day are the gym's calendar days (BUG-0199), the model is
 * told the gym's date and gets times in gym time (BUG-0213). The clock is
 * set to 01:30 Manila: the gym's date is a day after the UTC date (the server's date in production). Only Date is
 * faked; timers, sockets and the database run for real. Run the file with TZ=UTC as well as without.
 */
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** The latest 01:30 Manila (17:30 UTC) before the real now, so tokens issued under the fake clock are still valid. */
function lastHalfPastOneManila(): Date {
  const now = Date.now();
  const today1730 = new Date(now);
  today1730.setUTCHours(17, 30, 0, 0);
  return today1730.getTime() <= now ? today1730 : new Date(today1730.getTime() - DAY_MS);
}

const step = (content: LlmContent[]): LlmResult => ({
  message: { role: 'assistant', content },
  stopReason: 'end_turn',
  inputTokens: 10,
  outputTokens: 5,
  model: 'claude-haiku-4-5',
});
const toolUse = (id: string, name: string, input: Record<string, unknown>): LlmContent => ({ type: 'tool_use', id, name, input });

describe('Gym day boundaries: assistant dates and push de-duplication', () => {
  let t: TestApp;
  let world: World;
  let owner: string;

  const fakeNow = lastHalfPastOneManila();
  const utcDate = fakeNow.toISOString().slice(0, 10);
  const manilaToday = new Date(fakeNow.getTime() + DAY_MS).toISOString().slice(0, 10);
  const manilaYesterday = utcDate;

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
    // The world's own check-in is at the real now; move it well out of the way.
    await t.prisma.checkIn.update({
      where: { id: world.a.checkinId },
      data: { checkedInAt: new Date(fakeNow.getTime() - 20 * DAY_MS), checkedOutAt: new Date(fakeNow.getTime() - 20 * DAY_MS + HOUR_MS) },
    });
    // 00:30 Manila today and 23:30 Manila yesterday: both on the same UTC date.
    for (const at of [fakeNow.getTime() - HOUR_MS, fakeNow.getTime() - 2 * HOUR_MS]) {
      await t.prisma.checkIn.create({
        data: {
          gymId: world.a.gymId,
          memberId: world.a.member2.memberId,
          method: 'MANUAL_STAFF',
          checkedInAt: new Date(at),
          checkedOutAt: new Date(at + 30 * 60_000),
        },
      });
    }
    owner = (await gymLogin(t.app, world.a.gymCode, world.a.owner.email)).accessToken;
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    await t.close();
  });

  it('runs at 01:30 Manila, a day ahead of the UTC date', () => {
    expect(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()))
      .toBe('01:30');
    expect(new Date().toISOString().slice(0, 10)).toBe(utcDate);
  });

  it("answers check-ins today, the trend and a member's day with the gym's dates", async () => {
    jest
      .spyOn(fakeLlm, 'complete')
      .mockResolvedValueOnce(
        step([
          toolUse('t1', 'query_metric', { entity: 'checkins', metric: 'count', date_range: { preset: 'today' } }),
          toolUse('t2', 'get_trend', { entity: 'checkins', granularity: 'day', date_range: { last_n_days: 3 } }),
          toolUse('t3', 'get_member_checkin_status', { member_id: world.a.member2.memberId }),
          toolUse('t4', 'get_trend', { entity: 'checkins', granularity: 'week', date_range: { last_n_days: 14 } }),
        ]),
      )
      .mockResolvedValueOnce(step([{ type: 'text', text: 'One check-in today.' }]));

    const res = await api(t.app).post(`/gyms/${world.a.gymId}/insights/query`, { message: 'How many check-ins today?' }, owner);
    expect(res.status).toBe(201);
    expect(res.body.steps).toHaveLength(4);
    // The calls run in parallel, so read each result by its call id (in the tool results sent back to the model).
    const sentBack = (fakeLlm.complete as jest.Mock).mock.calls[1][0].messages as Array<{ content: LlmContent[] }>;
    const results = sentBack.flatMap((m) => m.content).filter((c) => c.type === 'tool_result');
    const resultOf = (id: string) => {
      const block = results.find((c) => c.type === 'tool_result' && c.toolUseId === id);
      return JSON.parse(block && block.type === 'tool_result' ? String(block.content) : 'null');
    };
    const [metric, dayTrend, member, weekTrend] = ['t1', 't2', 't3', 't4'].map(resultOf);

    // Only the 00:30 check-in is on the gym's today; the 23:30 one was yesterday in Manila.
    expect(metric).toEqual({ value: 1, period: { from: manilaToday, to: manilaToday, timeZone: 'Asia/Manila' } });

    const byDay = Object.fromEntries(dayTrend.rows.map((r: { period: string; value: number }) => [r.period, r.value]));
    expect(byDay[manilaToday]).toBe(1);
    expect(byDay[manilaYesterday]).toBe(1);
    expect(dayTrend.rows[dayTrend.rows.length - 1].period).toBe(manilaToday);

    expect(member).toMatchObject({ found: true, date: manilaToday, checkedIn: true, count: 1 });

    // Weeks start on Monday and hold both check-ins between them.
    for (const row of weekTrend.rows) expect(new Date(`${row.period}T00:00:00Z`).getUTCDay()).toBe(1);
    expect(weekTrend.rows.reduce((sum: number, r: { value: number }) => sum + r.value, 0)).toBe(2);
  });

  it("tells the model the gym's date, answers yesterday as the gym's previous day, and gives check-in times in gym time", async () => {
    // 23:50 Manila yesterday for member 1, whose only other check-in was 20 days ago.
    await t.prisma.checkIn.create({
      data: {
        gymId: world.a.gymId,
        memberId: world.a.member1.memberId,
        method: 'MANUAL_STAFF',
        checkedInAt: new Date(fakeNow.getTime() - 100 * 60_000),
        checkedOutAt: new Date(fakeNow.getTime() - 70 * 60_000),
      },
    });
    const complete = jest.spyOn(fakeLlm, 'complete');
    // The spy is shared with the test above; only this question's calls count.
    complete.mockClear();
    complete
      .mockResolvedValueOnce(
        step([
          toolUse('y1', 'query_metric', { entity: 'checkins', metric: 'count', date_range: { preset: 'yesterday' } }),
          toolUse('y2', 'get_trend', { entity: 'checkins', granularity: 'day', date_range: { preset: 'yesterday' } }),
          toolUse('y3', 'get_member_checkin_status', { member_id: world.a.member2.memberId }),
          toolUse('y4', 'get_member_checkin_status', { member_id: world.a.member1.memberId }),
        ]),
      )
      .mockResolvedValueOnce(step([{ type: 'text', text: 'Two check-ins yesterday.' }]));

    const res = await api(t.app).post(`/gyms/${world.a.gymId}/insights/query`, { message: 'How many check-ins yesterday?' }, owner);
    expect(res.status).toBe(201);

    const firstRequest = complete.mock.calls[0][0];
    // The date is in the question, not the system prompt.
    expect(firstRequest.system).not.toContain(manilaToday);
    const question = firstRequest.messages.find((m) => m.content.some((c) => c.type === 'text' && c.text === 'How many check-ins yesterday?'));
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', weekday: 'long' }).format(fakeNow);
    expect(question?.content[0]).toEqual({
      type: 'text',
      text: expect.stringContaining(`It is 01:30 on ${weekday} ${manilaToday} in the gym's time zone (Asia/Manila). Yesterday was`),
    });

    const sentBack = complete.mock.calls[1][0].messages;
    const results = sentBack.flatMap((m) => m.content).filter((c) => c.type === 'tool_result');
    const resultOf = (id: string) => {
      const block = results.find((c) => c.type === 'tool_result' && c.toolUseId === id);
      return JSON.parse(block && block.type === 'tool_result' ? String(block.content) : 'null');
    };
    const [count, trend, member2, member1] = ['y1', 'y2', 'y3', 'y4'].map(resultOf);

    // Yesterday in Manila: member 2 at 23:30 and member 1 at 23:50. The rolling last 24 hours would add 00:30 today.
    expect(count).toEqual({ value: 2, period: { from: manilaYesterday, to: manilaYesterday, timeZone: 'Asia/Manila' } });
    expect(trend.rows).toEqual([{ period: manilaYesterday, value: 2 }]);

    // 00:30 Manila today, reported as gym time (the UTC time would be 16:30 the day before).
    expect(member2).toMatchObject({
      found: true,
      date: manilaToday,
      timeZone: 'Asia/Manila',
      checkedIn: true,
      count: 1,
      lastCheckInOnDate: { date: manilaToday, time: '00:30', timeZone: 'Asia/Manila' },
      previousCheckIn: { date: manilaYesterday, time: '23:30', timeZone: 'Asia/Manila' },
    });
    // Not in today, but in yesterday: the earlier check-in is given separately, so it isn't "no record".
    expect(member1).toMatchObject({
      checkedIn: false,
      count: 0,
      lastCheckInOnDate: null,
      previousCheckIn: { date: manilaYesterday, time: '23:50', timeZone: 'Asia/Manila' },
    });
    expect(JSON.stringify([member1, member2])).not.toMatch(/T\d{2}:\d{2}:\d{2}/);
  });

  it("logs a push on the member's gym date and skips them for the rest of that day", async () => {
    const type = 'MEMBERSHIP_EXPIRY_WARNING';
    await t.prisma.gymMember.update({
      where: { id: world.a.member2.memberId },
      data: { expiryDate: new Date(`${new Date(Date.parse(`${manilaToday}T00:00:00Z`) + 5 * DAY_MS).toISOString().slice(0, 10)}T00:00:00Z`) },
    });
    await t.prisma.deviceToken.create({
      data: { userId: world.a.member2.userId, gymId: world.a.gymId, token: `ExponentPushToken[dates-${world.tag}]`, platform: 'ios' },
    });
    // Yesterday's warning in Manila (today's date in UTC): it must not stop today's.
    await t.prisma.notificationLog.create({
      data: { userId: world.a.member2.userId, type, sentDate: new Date(`${manilaYesterday}T00:00:00Z`) },
    });
    const repo = t.app.get(NotificationsRepository);
    const mine = (targets: { userId: string }[]) => targets.filter((x) => x.userId === world.a.member2.userId);

    const first = mine(await repo.findMembersExpiringSoonWithTokens(5, type, new Date()));
    expect(first).toEqual([expect.objectContaining({ sentDate: manilaToday })]);

    await repo.logNotification(world.a.member2.userId, type, manilaToday);
    expect(mine(await repo.findMembersExpiringSoonWithTokens(5, type, new Date()))).toEqual([]);

    const logged = await t.prisma.notificationLog.findMany({
      where: { userId: world.a.member2.userId, type },
      orderBy: { sentDate: 'asc' },
      select: { sentDate: true },
    });
    expect(logged.map((l) => l.sentDate.toISOString().slice(0, 10))).toEqual([manilaYesterday, manilaToday]);
  });
});
