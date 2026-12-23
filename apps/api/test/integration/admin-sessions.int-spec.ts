import * as bcrypt from 'bcrypt';
import { AccessTokenService } from '../../src/common/auth/access-token.service';
import { createTestApp, TestApp } from './support/test-app';
import { uniqueEmail } from './support/world';
import { api } from './support/http';

/** Admin access ends when the admin row changes, not when the token expires. */
describe('Admin sessions', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  /** A fresh admin and a token signed with their current session version. */
  async function newAdmin(passwordHash = 'not-used-here') {
    const email = uniqueEmail('admin');
    const row = await t.prisma.systemAdmin.create({ data: { email, passwordHash } });
    return { id: row.id, email, token: await tokenFor(row.id) };
  }

  async function tokenFor(id: string): Promise<string> {
    const row = await t.prisma.systemAdmin.findUniqueOrThrow({ where: { id } });
    return t.app.get(AccessTokenService).signAdmin({ sub: row.id, type: 'system_admin', email: row.email, sessionVersion: row.sessionVersion });
  }

  const stats = (token: string) => api(t.app).get('/admin/stats', token);
  const version = async (id: string) => (await t.prisma.systemAdmin.findUniqueOrThrow({ where: { id } })).sessionVersion;

  it('refuses the token once the admin is deactivated, and old tokens stay refused after reactivation', async () => {
    const admin = await newAdmin();
    expect((await stats(admin.token)).status).toBe(200);

    await t.prisma.systemAdmin.update({ where: { id: admin.id }, data: { isActive: false } });
    expect((await stats(admin.token)).status).toBe(401);
    // Even a token signed with the new version is refused while inactive.
    expect((await stats(await tokenFor(admin.id))).status).toBe(401);

    await t.prisma.systemAdmin.update({ where: { id: admin.id }, data: { isActive: true } });
    expect((await stats(admin.token)).status).toBe(401);
    expect((await stats(await tokenFor(admin.id))).status).toBe(200);
  });

  it('refuses the token once the admin is removed', async () => {
    const admin = await newAdmin();
    await t.prisma.systemAdmin.delete({ where: { id: admin.id } });
    expect((await stats(admin.token)).status).toBe(401);
  });

  it('refuses the token once the password changes', async () => {
    const admin = await newAdmin();
    await t.prisma.systemAdmin.update({ where: { id: admin.id }, data: { passwordHash: 'another-hash' } });
    expect((await stats(admin.token)).status).toBe(401);
  });

  it('refuses the token once an enrolled authenticator is reset, but not when a code step is recorded', async () => {
    const admin = await newAdmin();
    await t.prisma.systemAdmin.update({
      where: { id: admin.id },
      data: { mfaSecretEncrypted: 'v1:enc', mfaEnabledAt: new Date(), mfaLastUsedStep: 1 },
    });
    // First enrolment doesn't end sessions (there were none before it).
    const enrolled = await tokenFor(admin.id);
    expect(await version(admin.id)).toBe(0);
    await t.prisma.systemAdmin.update({ where: { id: admin.id }, data: { mfaLastUsedStep: 2 } });
    expect((await stats(enrolled)).status).toBe(200);

    // What db/scripts/reset-admin-mfa.ts does.
    await t.prisma.systemAdmin.update({
      where: { id: admin.id },
      data: { mfaSecretEncrypted: null, mfaEnabledAt: null, mfaLastUsedStep: null },
    });
    expect((await stats(enrolled)).status).toBe(401);
  });

  it('refuses the token on the organization admin route too', async () => {
    const admin = await newAdmin();
    await t.prisma.systemAdmin.update({ where: { id: admin.id }, data: { isActive: false } });
    const res = await api(t.app).post('/organizations', { name: 'Nope Org' }, admin.token);
    expect(res.status).toBe(401);
  });

  it('refuses sign-in for a deactivated admin, and a step token issued before deactivation', async () => {
    const password = 'Admin-Pass-12345';
    const admin = await newAdmin(await bcrypt.hash(password, 10));
    const http = api(t.app);

    const step = await http.post('/auth/admin/login', { email: admin.email, password });
    expect(step.status).toBe(200);

    await t.prisma.systemAdmin.update({ where: { id: admin.id }, data: { isActive: false } });
    expect((await http.post('/auth/admin/mfa/setup', { mfaToken: step.body.mfaToken })).status).toBe(401);

    const refused = await http.post('/auth/admin/login', { email: admin.email, password });
    expect(refused.status).toBe(401);
    expect(refused.body.mfaToken).toBeUndefined();
  });
});
