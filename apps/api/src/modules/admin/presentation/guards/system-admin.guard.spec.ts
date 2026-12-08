import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import { SystemAdminGuard } from './system-admin.guard';
import { AccessTokenService } from '../../../../common/auth/access-token.service';

const CONFIG: Record<string, string> = {
  'jwt.accessSecret': 'user-secret-user-secret-user-secret-0001',
  'jwt.accessExpiresIn': '15m',
  'jwt.adminSecret': 'admin-secret-admin-secret-admin-secret-01',
  'jwt.adminExpiresIn': '1h',
  'jwt.issuer': 'gym-saas-api',
};
const config = { getOrThrow: (key: string) => CONFIG[key] } as unknown as ConfigService;
const tokens = new AccessTokenService(new JwtService({}), config);

function ctx(authorization?: string) {
  const req: Record<string, unknown> = { headers: { authorization } };
  return { req, context: { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext };
}

describe('SystemAdminGuard', () => {
  const guard = new SystemAdminGuard(tokens);

  it('accepts an admin token and sets request.admin', () => {
    const { req, context } = ctx(`Bearer ${tokens.signAdmin({ sub: 'a1', type: 'system_admin', email: 'a@x.com' })}`);
    expect(guard.canActivate(context)).toBe(true);
    expect(req.admin).toMatchObject({ sub: 'a1', type: 'system_admin' });
  });

  it('rejects a gym token', () => {
    const user = tokens.signUser({ sub: 'u1', type: 'gym', gymId: 'g1', roles: ['OWNER'], permissions: [] });
    expect(() => guard.canActivate(ctx(`Bearer ${user}`).context)).toThrow(UnauthorizedException);
  });

  it('rejects the MFA step token (password alone is not enough)', () => {
    expect(() => guard.canActivate(ctx(`Bearer ${tokens.signAdminMfa('a1')}`).context)).toThrow(UnauthorizedException);
  });

  it('rejects a missing header', () => {
    expect(() => guard.canActivate(ctx().context)).toThrow(UnauthorizedException);
  });
});
