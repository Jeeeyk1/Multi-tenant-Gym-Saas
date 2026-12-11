import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { api, gymLogin } from './support/http';

describe('Abuse limits', () => {
  let t: TestApp;
  let world: World;
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    tokens.member = (await gymLogin(t.app, world.a.gymCode, world.a.member1.email)).accessToken;
    tokens.owner = (await gymLogin(t.app, world.a.gymCode, world.a.owner.email)).accessToken;
  });
  afterAll(() => t.close());

  it.each(['abc', '-1', '0', '1.5', '1000'])('answers 400, not 500, to a bad page size %p', async (limit) => {
    const res = await api(t.app).get(`/gyms/${world.a.gymId}/workout-sessions?limit=${limit}`, tokens.member);
    expect(res.status).toBe(400);
  });

  it('accepts a single emoji reaction and refuses anything else', async () => {
    const react = (emoji: string) =>
      api(t.app).post(
        `/gyms/${world.a.gymId}/conversations/${world.a.generalConversationId}/messages/${world.a.messageId}/react`,
        { emoji },
        tokens.member,
      );
    expect((await react('lol')).status).toBe(400);
    expect((await react('👍👍')).status).toBe(400);
    expect((await react('👍')).status).toBeLessThan(300);
  });

  it('caps how many different reactions one person puts on one message', async () => {
    const emoji = ['😀', '😂', '🔥', '💪', '🎉', '🙌', '❤️'];
    const statuses: number[] = [];
    for (const e of emoji) {
      const res = await api(t.app).post(
        `/gyms/${world.a.gymId}/conversations/${world.a.generalConversationId}/messages/${world.a.messageId}/react`,
        { emoji: e },
        tokens.owner,
      );
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 6).every((s) => s < 300)).toBe(true);
    expect(statuses[6]).toBe(409);
  });
});
