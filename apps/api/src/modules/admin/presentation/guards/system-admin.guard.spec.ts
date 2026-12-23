import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import { SystemAdminGuard } from './system-admin.guard';
import { AccessTokenService } from '../../../../common/auth/access-token.service';
import type { PrismaService } from '../../../../common/prisma/prisma.service';

const CONFIG: Record<string, string> = {
  'jwt.accessSecret': 'user-secret-user-secret-user-secret-0001',
  'jwt.accessExpiresIn': '15m',
  'jwt.adminSecret': 'admin-secret-admin-secret-admin-secret-01',
  'jwt.adminExpiresIn': '1h',
  'jwt.issuer': 'gym-saas-api',
};
const config = { getOrThrow: (key: string) => CONFIG[key] } as unknown as ConfigService;
const tokens = new AccessTokenService(new JwtService({}), config);
const findUnique = jest.fn();
const prisma = { systemAdmin: { findUnique } } as unknown as PrismaService;

function ctx(authorization?: string) {
  const req: Record<string, unknown> = { headers: { authorization } };
  return { req, context: { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext };
}

const adminToken = (sessionVersion = 3) =>
  `Bearer ${tokens.signAdmin({ sub: 'a1', type: 'system_admin', email: 'a@x.com', sessionVersion })}`;

describe('SystemAdminGuard', () => {
  const guard = new SystemAdminGuard(tokens, prisma);

  beforeEach(() => {
    findUnique.mockReset();
    findUnique.mockResolvedValue({ isActive: true, sessionVersion: 3 });
  });

  it('accepts an admin token for an active admin with the current session version, and sets request.admin', async () => {
    const { req, context } = ctx(adminToken());
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(req.admin).toMatchObject({ sub: 'a1', type: 'system_admin', sessionVersion: 3 });
    expect(findUnique).toHaveBeenCalledWith({ where: { id: 'a1' }, select: { isActive: true, sessionVersion: true } });
  });

  it('rejects the token of an admin that no longer exists', async () => {
    findUnique.mockResolvedValue(null);
    await expect(guard.canActivate(ctx(adminToken()).context)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects the token of a deactivated admin', async () => {
    findUnique.mockResolvedValue({ isActive: false, sessionVersion: 3 });
    await expect(guard.canActivate(ctx(adminToken()).context)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a token issued before the session version moved on', async () => {
    findUnique.mockResolvedValue({ isActive: true, sessionVersion: 4 });
    const { req, context } = ctx(adminToken(3));
    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    expect(req.admin).toBeUndefined();
  });

  it('rejects a token without a session version', async () => {
    findUnique.mockResolvedValue({ isActive: true, sessionVersion: 0 });
    const legacy = tokens.signAdmin({ sub: 'a1', type: 'system_admin', email: 'a@x.com' } as never);
    await expect(guard.canActivate(ctx(`Bearer ${legacy}`).context)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a gym token without reading the database', async () => {
    const user = tokens.signUser({ sub: 'u1', type: 'gym', gymId: 'g1', roles: ['OWNER'], permissions: [] });
    await expect(guard.canActivate(ctx(`Bearer ${user}`).context)).rejects.toThrow(UnauthorizedException);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('rejects the MFA step token (password alone is not enough)', async () => {
    await expect(guard.canActivate(ctx(`Bearer ${tokens.signAdminMfa('a1', 3)}`).context)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a missing header', async () => {
    await expect(guard.canActivate(ctx().context)).rejects.toThrow(UnauthorizedException);
  });
});
