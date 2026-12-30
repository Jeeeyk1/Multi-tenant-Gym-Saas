import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, PASSWORD, uniqueEmail, World } from './support/world';
import { api, uniqueIp } from './support/http';
import { INTERNAL_PROXY_SECRET } from './setup/set-env';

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

  it('locks one account for one address after 10 failed sign-ins, even with the right password', async () => {
    const attacker = uniqueIp();
    const login = (password: string, ip: string) =>
      api(t.app, { ip }).post('/auth/gym/login', { gymCode: world.a.gymCode, email: world.a.member2.email, password });
    for (let i = 0; i < 10; i++) expect((await login('wrong-password', attacker)).status).toBe(401);
    // Start the minute's per-address route limit afresh: the per-account lockout is what's tested.
    // Only this address's bucket (auth-throttle.guard.ts), so no other test's or run's counter is touched.
    await t.redis.getClient().del(`throttle:auth:AuthController.gymLogin:${attacker}`);

    expect((await login(PASSWORD, attacker)).status).toBe(429);
    // The account owner, from another address, still signs in.
    expect((await login(PASSWORD, uniqueIp())).status).toBe(200);
    // Another account is not affected either.
    const other = await api(t.app, { ip: attacker }).post('/auth/gym/login', {
      gymCode: world.a.gymCode,
      email: world.a.member1.email,
      password: PASSWORD,
    });
    expect(other.status).toBe(200);
  });

  it('shares one bucket between spellings of a path, and other spellings are not routes', async () => {
    const http = api(t.app, { ip: uniqueIp() });
    const body = () => ({ gymCode: world.a.gymCode, email: uniqueEmail('nobody'), password: 'wrong' });
    expect((await http.post('/AUTH/GYM/LOGIN', body())).status).toBe(404);
    expect((await http.post('/auth/gym/login/', body())).status).toBe(404);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await http.post('/auth/gym/login', body())).status);
    expect(statuses[10]).toBe(429);
  });

  it('counts each web visitor separately when the web server forwards the visitor IP with the shared secret', async () => {
    const webServer = uniqueIp();
    const asWebServer = (visitor: string, secret: string) =>
      api(t.app, { ip: webServer })
        .post('/auth/gym/login', undefined)
        .set('X-FitOps-Internal', secret)
        .set('X-FitOps-Client-IP', visitor)
        .send({ gymCode: world.a.gymCode, email: uniqueEmail('nobody'), password: 'wrong' });

    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await asWebServer(uniqueIp(), INTERNAL_PROXY_SECRET)).status);
    expect(statuses.every((s) => s === 401)).toBe(true);

    // Without the right secret the header is ignored and the server's own address is counted.
    const spoofed: number[] = [];
    for (let i = 0; i < 11; i++) spoofed.push((await asWebServer(uniqueIp(), 'not-the-secret')).status);
    expect(spoofed[10]).toBe(429);
  });
});
