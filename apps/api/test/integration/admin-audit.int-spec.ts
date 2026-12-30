import { AccessTokenService } from '../../src/common/auth/access-token.service';
import { AdminAuditRepository } from '../../src/modules/admin-audit/infrastructure/persistence/admin-audit.repository';
import { createTestApp, TestApp } from './support/test-app';
import { uniqueEmail, uniqueTag } from './support/world';
import { api } from './support/http';

/** The admin audit trail, admin sign-out on the server, and the public gym lookup. */
describe('Admin audit trail and sign-out', () => {
  let t: TestApp;
  let adminId: string;
  let admin: string;
  let billingPlanId: string;

  async function newAdminToken(): Promise<{ id: string; token: string }> {
    const email = uniqueEmail('admin');
    const row = await t.prisma.systemAdmin.create({ data: { email, passwordHash: 'not-used-here' } });
    const token = t.app.get(AccessTokenService).signAdmin({ sub: row.id, type: 'system_admin', email, sessionVersion: row.sessionVersion });
    return { id: row.id, token };
  }

  beforeAll(async () => {
    t = await createTestApp();
    ({ id: adminId, token: admin } = await newAdminToken());
    billingPlanId = (await t.prisma.plan.findFirstOrThrow({ where: { isActive: true }, select: { id: true } })).id;
  });
  afterAll(() => t.close());

  const newGym = async (ip?: string) => {
    const ownerEmail = uniqueEmail('owner');
    const body = {
      gymName: 'Audit Gym',
      gymCode: `AU${uniqueTag().toUpperCase()}`.slice(0, 12),
      ownerEmail,
      ownerFullName: 'Olga Owner',
      planId: billingPlanId,
      trialDays: 14,
    };
    const res = await api(t.app, ip ? { ip } : {}).post('/admin/gyms', body, admin);
    expect(res.status).toBe(201);
    return { gymId: res.body.gymId as string, gymCode: body.gymCode, ownerEmail };
  };

  it('records a gym create and a status change with who, what, before, after, IP subject and request id', async () => {
    const { gymId, ownerEmail } = await newGym('203.0.113.9');
    const status = await api(t.app).patch(`/admin/gyms/${gymId}/status`, { status: 'SUSPENDED' }, admin).set('X-Request-Id', 'audit-req-1');
    expect(status.status).toBe(200);

    const rows = await t.prisma.adminAuditLog.findMany({ where: { targetId: gymId }, orderBy: { createdAt: 'asc' } });
    expect(rows.map((r) => r.action)).toEqual(['GYM_CREATED', 'GYM_STATUS_CHANGED']);
    expect(rows[0]).toMatchObject({ adminId, targetType: 'GYM', ipSubject: '203.0.113.9' });
    expect(rows[1]).toMatchObject({ before: { status: 'ACTIVE' }, after: { status: 'SUSPENDED' }, requestId: 'audit-req-1' });
    // No personal data in the entries.
    expect(JSON.stringify(rows)).not.toContain(ownerEmail);
    expect(JSON.stringify(rows)).not.toContain('Olga');
  });

  it('lists entries newest first, filtered by target, for system admins only', async () => {
    const { gymId } = await newGym();
    await api(t.app).post(`/admin/gyms/${gymId}/extend-trial`, { days: 7 }, admin).expect(200);

    const res = await api(t.app).get(`/admin/audit-log?targetType=GYM&targetId=${gymId}`, admin);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 1, page: 1 });
    expect(res.body.entries[0]).toMatchObject({ action: 'GYM_CREATED', targetId: gymId });

    const trial = await api(t.app).get('/admin/audit-log?targetType=SUBSCRIPTION&limit=5', admin);
    expect(trial.body.entries[0]).toMatchObject({ action: 'TRIAL_EXTENDED', after: expect.objectContaining({ gymId, additionalDays: 7 }) });

    expect((await api(t.app).get('/admin/audit-log')).status).toBe(401);
    expect((await api(t.app).get('/admin/audit-log?targetType=NOPE', admin)).status).toBe(400);
    expect((await api(t.app).get('/admin/audit-log?targetType=ORGANIZATION', admin)).status).toBe(200);
  });

  it('records landing plan create, update and delete', async () => {
    const created = await api(t.app).post('/admin/plans', { name: 'Audit Plan', priceMonthly: 999, features: [] }, admin);
    expect(created.status).toBe(201);
    const id = created.body.id as string;
    await api(t.app).patch(`/admin/plans/${id}`, { priceMonthly: 1299 }, admin).expect(200);
    await api(t.app).delete(`/admin/plans/${id}`, admin).expect(204);

    const rows = await t.prisma.adminAuditLog.findMany({ where: { targetId: id }, orderBy: { createdAt: 'asc' } });
    expect(rows.map((r) => r.action)).toEqual(['PLAN_CREATED', 'PLAN_UPDATED', 'PLAN_DELETED']);
    expect(rows[1]).toMatchObject({ before: expect.objectContaining({ priceMonthly: '999' }), after: expect.objectContaining({ priceMonthly: '1299', changedFields: ['priceMonthly'] }) });
    // Ids, statuses, dates and amounts only: the plan's name is not stored.
    expect(JSON.stringify(rows)).not.toContain('Audit Plan');
  });

  describe('when the audit entry cannot be written, the change rolls back', () => {
    afterEach(() => jest.restoreAllMocks());
    const failNextAuditInsert = () =>
      jest.spyOn(t.app.get(AdminAuditRepository), 'insert').mockRejectedValueOnce(new Error('audit insert failed'));

    it('gym status', async () => {
      const { gymId } = await newGym();
      failNextAuditInsert();
      expect((await api(t.app).patch(`/admin/gyms/${gymId}/status`, { status: 'SUSPENDED' }, admin)).status).toBe(500);
      expect((await t.prisma.gym.findUniqueOrThrow({ where: { id: gymId } })).status).toBe('ACTIVE');
      expect(await t.prisma.adminAuditLog.count({ where: { targetId: gymId, action: 'GYM_STATUS_CHANGED' } })).toBe(0);
    });

    it('landing plan create', async () => {
      const name = `Rollback Plan ${uniqueTag()}`;
      failNextAuditInsert();
      expect((await api(t.app).post('/admin/plans', { name, priceMonthly: 999, features: [] }, admin)).status).toBe(500);
      expect(await t.prisma.saasPlan.count({ where: { name } })).toBe(0);
    });

    it('gym create', async () => {
      const gymCode = `RB${uniqueTag().toUpperCase()}`;
      failNextAuditInsert();
      const body = { gymName: 'Rollback Gym', gymCode, ownerEmail: uniqueEmail('owner'), ownerFullName: 'Olga Owner', planId: billingPlanId, trialDays: 14 };
      expect((await api(t.app).post('/admin/gyms', body, admin)).status).toBe(500);
      expect(await t.prisma.gym.count({ where: { code: gymCode } })).toBe(0);
    });
  });

  it('records a null IP subject when the client address is not an IP', async () => {
    const { gymId } = await newGym('not-an-ip-'.repeat(10));
    const row = await t.prisma.adminAuditLog.findFirstOrThrow({ where: { targetId: gymId, action: 'GYM_CREATED' } });
    expect(row.ipSubject).toBeNull();
  });

  it('refuses to update, delete or truncate an entry', async () => {
    const row = await t.prisma.adminAuditLog.findFirstOrThrow({ where: { adminId } });
    await expect(t.prisma.$executeRaw`UPDATE admin_audit_log SET action = 'X' WHERE id = ${row.id}::uuid`).rejects.toThrow(/append-only/);
    await expect(t.prisma.$executeRaw`DELETE FROM admin_audit_log WHERE id = ${row.id}::uuid`).rejects.toThrow(/append-only/);
    await expect(t.prisma.$executeRawUnsafe('TRUNCATE admin_audit_log')).rejects.toThrow(/append-only/);
  });

  it('admin sign-out ends the session on the server', async () => {
    const other = await newAdminToken();
    expect((await api(t.app).get('/admin/stats', other.token)).status).toBe(200);

    expect((await api(t.app).post('/auth/admin/logout', {}, other.token)).status).toBe(204);
    expect((await api(t.app).get('/admin/stats', other.token)).status).toBe(401);
    // The same token can't sign out again, and a gym token or none is refused.
    expect((await api(t.app).post('/auth/admin/logout', {}, other.token)).status).toBe(401);
    expect((await api(t.app).post('/auth/admin/logout', {})).status).toBe(401);
  });

  it('GET /gyms/:code answers only the name and branding', async () => {
    const { gymCode } = await newGym();
    const res = await api(t.app).get(`/gyms/${gymCode}`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['code', 'logoUrl', 'name', 'primaryColor', 'secondaryColor']);
    expect((await api(t.app).get('/gyms/NOSUCHGYM99')).status).toBe(404);
  });
});
