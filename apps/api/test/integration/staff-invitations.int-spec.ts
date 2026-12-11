import { hashToken } from '../../src/common/auth/token-hash';
import { StaffInvitationStatus, StaffListEntryKind, StaffRole } from '../../src/common/enums';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, PASSWORD, uniqueEmail, uniqueTag, World } from './support/world';
import { api, gymLogin } from './support/http';

const STORED_PHONE = '+63 917 555 0101';

/** A throwaway password made at run time, so no password text is committed. */
const newPassword = () => `Int-${uniqueTag()}-${uniqueTag()}`;

/**
 * Staff invitations across two gyms: gym B invites someone who already has an account at gym A. Until
 * that person accepts, gym B has no staff record for them and sees only what gym B typed.
 */
describe('Staff invitations', () => {
  let t: TestApp;
  let world: World;
  let ownerB: string;
  let storedName: string;

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    ownerB = (await gymLogin(t.app, world.b.gymCode, world.b.owner.email)).accessToken;
    // What gym A's staff member has on their account: gym B must never see it before they accept.
    const stored = await t.prisma.user.update({
      where: { id: world.a.staff.userId },
      data: { phone: STORED_PHONE },
      select: { fullName: true },
    });
    storedName = stored.fullName;
  });
  afterAll(() => t.close());

  const invite = (email: string, fullName = 'Typed By Gym B', role = StaffRole.TRAINER) =>
    api(t.app).post(`/gyms/${world.b.gymId}/staff`, { email, fullName, role }, ownerB);
  const staffList = () => api(t.app).get(`/gyms/${world.b.gymId}/staff`, ownerB);
  const lastToken = (email: string) => t.email.lastToken('sendStaffInvitation', email);

  it('answers the same for an email with an account and one without', async () => {
    const existing = await invite(world.a.staff.email);
    const fresh = await invite(uniqueEmail('fresh'));

    expect(existing.status).toBe(201);
    expect(fresh.status).toBe(201);
    expect(Object.keys(existing.body).sort()).toEqual(Object.keys(fresh.body).sort());
    expect(existing.body).toMatchObject({ status: StaffInvitationStatus.PENDING, emailSent: true });
    expect(fresh.body).toMatchObject({ status: StaffInvitationStatus.PENDING, emailSent: true });
    expect(existing.text).not.toContain(world.a.staff.userId);
  });

  it("gives gym B no staff record and none of gym A's stored details before the person accepts", async () => {
    expect(
      await t.prisma.gymStaff.count({ where: { gymId: world.b.gymId, userId: world.a.staff.userId } }),
    ).toBe(0);

    const list = await staffList();
    expect(list.status).toBe(200);
    const entry = list.body.find((e: { email?: string }) => e.email === world.a.staff.email);
    expect(entry).toMatchObject({
      kind: StaffListEntryKind.INVITATION,
      fullName: 'Typed By Gym B',
      phone: null,
      role: StaffRole.TRAINER,
      expired: false,
    });
    expect(list.text).not.toContain(storedName);
    expect(list.text).not.toContain(STORED_PHONE);
    expect(list.text).not.toContain(world.a.staff.userId);
    // A pending invite gives no access to gym B.
    const signIn = await api(t.app).post('/auth/gym/login', {
      gymCode: world.b.gymCode,
      email: world.a.staff.email,
      password: PASSWORD,
    });
    expect(signIn.status).not.toBe(200);
  });

  it('stores only the hash of the emailed token', async () => {
    const token = lastToken(world.a.staff.email);
    expect(await t.prisma.staffInvitation.count({ where: { tokenHash: token } })).toBe(0);
    expect(await t.prisma.staffInvitation.count({ where: { tokenHash: hashToken(token) } })).toBe(1);
  });

  it('refuses to accept while signed in as someone else, and changes nothing', async () => {
    const token = lastToken(world.a.staff.email);
    const otherSession = (await gymLogin(t.app, world.a.gymCode, world.a.owner.email)).accessToken;

    const preview = await api(t.app).post('/auth/staff-invite/preview', { token }, otherSession);
    expect(preview.status).toBe(403);
    expect(preview.body.code).toBe('SIGNED_IN_AS_DIFFERENT_USER');
    const accept = await api(t.app).post('/auth/staff-invite/accept', { token }, otherSession);
    expect(accept.status).toBe(403);
    expect(accept.body.code).toBe('SIGNED_IN_AS_DIFFERENT_USER');
    // A stale or forged session is refused too, never treated as signed out.
    expect((await api(t.app).post('/auth/staff-invite/accept', { token }, 'not-a-jwt')).status).toBe(401);
    expect(await t.prisma.gymStaff.count({ where: { gymId: world.b.gymId, userId: world.a.staff.userId } })).toBe(0);
  });

  it('lets the invited person accept with the link: they join gym B with the invited role and keep their password', async () => {
    const token = lastToken(world.a.staff.email);
    const session = (await gymLogin(t.app, world.a.gymCode, world.a.staff.email)).accessToken;

    const preview = await api(t.app).post('/auth/staff-invite/preview', { token }, session);
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({ gymName: expect.any(String), role: StaffRole.TRAINER, passwordRequired: false });

    // A password sent along is ignored: an existing password is never replaced from an invitation.
    const accepted = await api(t.app).post('/auth/staff-invite/accept', { token, password: newPassword() }, session);
    expect(accepted.status).toBe(200);
    expect(accepted.body).toEqual({ gymName: expect.any(String), signIn: { type: 'gym', code: world.b.gymCode } });

    const staffB = await t.prisma.gymStaff.findUniqueOrThrow({
      where: { gymId_userId: { gymId: world.b.gymId, userId: world.a.staff.userId } },
      select: { isActive: true, roles: { select: { role: { select: { name: true } } } } },
    });
    expect(staffB).toEqual({ isActive: true, roles: [{ role: { name: StaffRole.TRAINER } }] });
    await gymLogin(t.app, world.b.gymCode, world.a.staff.email, PASSWORD);
    await gymLogin(t.app, world.a.gymCode, world.a.staff.email, PASSWORD);

    const again = await api(t.app).post('/auth/staff-invite/accept', { token });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('STAFF_INVITE_USED');

    // Now on gym B's team: listed as staff, no longer as an invitation.
    const list = await staffList();
    const entries = list.body.filter((e: { email?: string; user?: { email: string } }) =>
      [e.email, e.user?.email].includes(world.a.staff.email),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].kind).toBe(StaffListEntryKind.STAFF);
  });

  it('creates the account for a new person, with the typed name and the password they choose', async () => {
    const email = uniqueEmail('new-staff');
    expect((await invite(email, 'Brand New')).status).toBe(201);
    const token = lastToken(email);

    const preview = await api(t.app).post('/auth/staff-invite/preview', { token });
    expect(preview.body).toMatchObject({ email, fullName: 'Brand New', passwordRequired: true });
    const noPassword = await api(t.app).post('/auth/staff-invite/accept', { token });
    expect(noPassword.status).toBe(422);
    expect(noPassword.body.code).toBe('PASSWORD_REQUIRED');

    const password = newPassword();
    expect((await api(t.app).post('/auth/staff-invite/accept', { token, password })).status).toBe(200);
    const user = await t.prisma.user.findUniqueOrThrow({ where: { email }, select: { fullName: true, emailVerifiedAt: true } });
    expect(user.fullName).toBe('Brand New');
    expect(user.emailVerifiedAt).not.toBeNull();
    await gymLogin(t.app, world.b.gymCode, email, password);
  });

  it('refuses a second invite while one is open', async () => {
    const email = uniqueEmail('twice');
    expect((await invite(email)).status).toBe(201);
    const second = await invite(email);
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('STAFF_INVITE_PENDING');
  });

  it('lets the owner cancel an invitation, after which the link no longer works', async () => {
    const email = uniqueEmail('cancelled');
    const { body } = await invite(email);
    const token = lastToken(email);

    expect((await api(t.app).delete(`/gyms/${world.b.gymId}/staff/invitations/${body.invitationId}`, ownerB)).status).toBe(204);
    const accept = await api(t.app).post('/auth/staff-invite/accept', { token, password: newPassword() });
    expect(accept.status).toBe(404);
    expect(accept.body.code).toBe('STAFF_INVITE_INVALID');
    expect(await t.prisma.user.count({ where: { email } })).toBe(0);
    expect((await api(t.app).delete(`/gyms/${world.b.gymId}/staff/invitations/${body.invitationId}`, ownerB)).status).toBe(404);
  });

  it('resends with a new link; the earlier link stops working; an expired invite can be resent', async () => {
    const email = uniqueEmail('resent');
    const { body } = await invite(email);
    const first = lastToken(email);
    await t.prisma.staffInvitation.update({ where: { id: body.invitationId }, data: { expiresAt: new Date(Date.now() - 1000) } });

    const expired = await api(t.app).post('/auth/staff-invite/preview', { token: first });
    expect(expired.status).toBe(409);
    expect(expired.body.code).toBe('STAFF_INVITE_EXPIRED');
    const listed = (await staffList()).body.find((e: { id: string }) => e.id === body.invitationId);
    expect(listed).toMatchObject({ expired: true });

    const resent = await api(t.app).post(`/gyms/${world.b.gymId}/staff/invitations/${body.invitationId}/resend`, {}, ownerB);
    expect(resent.status).toBe(200);
    expect(resent.body).toMatchObject({ email, emailSent: true });
    const second = lastToken(email);
    expect(second).not.toBe(first);

    expect((await api(t.app).post('/auth/staff-invite/preview', { token: first })).status).toBe(404);
    expect((await api(t.app).post('/auth/staff-invite/accept', { token: second, password: newPassword() })).status).toBe(200);
  });

  it("does not let gym A cancel or resend gym B's invitation", async () => {
    const ownerA = (await gymLogin(t.app, world.a.gymCode, world.a.owner.email)).accessToken;
    const http = api(t.app);
    const id = world.b.staffInvitationId;
    expect((await http.delete(`/gyms/${world.a.gymId}/staff/invitations/${id}`, ownerA)).status).toBe(404);
    expect((await http.post(`/gyms/${world.a.gymId}/staff/invitations/${id}/resend`, {}, ownerA)).status).toBe(404);
    expect((await http.delete(`/gyms/${world.b.gymId}/staff/invitations/${id}`, ownerA)).status).toBe(403);
    const row = await t.prisma.staffInvitation.findUniqueOrThrow({ where: { id }, select: { status: true } });
    expect(row.status).toBe(StaffInvitationStatus.PENDING);
  });

  it('does not let staff without staff.manage see or act on invitations', async () => {
    const staffB = (await gymLogin(t.app, world.b.gymCode, world.b.staff.email)).accessToken;
    const http = api(t.app);
    expect((await http.post(`/gyms/${world.b.gymId}/staff`, { email: uniqueEmail('x'), fullName: 'X Y' }, staffB)).status).toBe(403);
    expect((await http.delete(`/gyms/${world.b.gymId}/staff/invitations/${world.b.staffInvitationId}`, staffB)).status).toBe(403);
  });
});
