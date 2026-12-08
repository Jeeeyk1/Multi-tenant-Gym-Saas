import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, PASSWORD, uniqueEmail, World } from './support/world';
import { api, uniqueIp } from './support/http';

describe('Rate limits', () => {
  let t: TestApp;
  let world: World;

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
  });
  afterAll(() => t.close());

  it('answers 429 to the 11th sign-in attempt from one address within a minute', async () => {
    const http = api(t.app, { ip: uniqueIp() });
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      // A different unknown email each time, so only the per-address limit applies.
      const res = await http.post('/auth/gym/login', { gymCode: world.a.gymCode, email: uniqueEmail('nobody'), password: 'wrong' });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it('locks one account after 10 failed sign-ins, from any address, even with the right password', async () => {
    const login = (password: string) =>
      api(t.app).post('/auth/gym/login', { gymCode: world.a.gymCode, email: world.a.member2.email, password });
    for (let i = 0; i < 10; i++) expect((await login('wrong-password')).status).toBe(401);

    const locked = await login(PASSWORD);
    expect(locked.status).toBe(429);
    // Another account is not affected.
    const other = await api(t.app).post('/auth/gym/login', {
      gymCode: world.a.gymCode,
      email: world.a.member1.email,
      password: PASSWORD,
    });
    expect(other.status).toBe(200);
  });
});
