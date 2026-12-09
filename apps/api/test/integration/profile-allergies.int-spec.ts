import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, PASSWORD, World } from './support/world';
import { api, gymLogin } from './support/http';

describe('Member allergies', () => {
  let t: TestApp;
  let world: World;
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    tokens.member = (await gymLogin(t.app, world.a.gymCode, world.a.member1.email)).accessToken;
    tokens.staff = (await gymLogin(t.app, world.a.gymCode, world.a.staff.email)).accessToken;
  });
  afterAll(() => t.close());

  const gym = () => `/gyms/${world.a.gymId}`;

  it('saves them on the profile, refuses unknown ones, and hides them from staff', async () => {
    const http = api(t.app);
    const saved = await http.patch(`${gym()}/members/me/profile`, { allergies: ['PEANUTS', 'SHELLFISH'], allergyNote: ' kiwi ' }, tokens.member);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ allergies: ['PEANUTS', 'SHELLFISH'], allergyNote: 'kiwi' });

    const read = await http.get(`${gym()}/members/me/profile`, tokens.member);
    expect(read.body).toMatchObject({ allergies: ['PEANUTS', 'SHELLFISH'], allergyNote: 'kiwi' });

    expect((await http.patch(`${gym()}/members/me/profile`, { allergies: ['KIWI'] }, tokens.member)).status).toBe(400);
    expect((await http.patch(`${gym()}/members/me/profile`, { allergyNote: 'k'.repeat(201) }, tokens.member)).status).toBe(400);

    const staffView = await http.get(`${gym()}/members/${world.a.member1.memberId}/profile`, tokens.staff);
    expect(staffView.status).toBe(200);
    expect(staffView.body).not.toHaveProperty('allergies');
    expect(staffView.body).not.toHaveProperty('allergyNote');
  });

  it('removes them when the member deletes their account', async () => {
    const res = await api(t.app).post(`${gym()}/members/me/delete-account`, { password: PASSWORD }, tokens.member);
    expect(res.status).toBe(200);
    expect(await t.prisma.memberProfile.findUnique({ where: { memberId: world.a.member1.memberId } })).toBeNull();
  });
});
