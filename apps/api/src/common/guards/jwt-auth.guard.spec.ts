import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AccessTokenService } from '../auth/access-token.service';

const CONFIG: Record<string, string> = {
  'jwt.accessSecret': 'user-secret-user-secret-user-secret-0001',
  'jwt.accessExpiresIn': '15m',
  'jwt.adminSecret': 'admin-secret-admin-secret-admin-secret-01',
  'jwt.adminExpiresIn': '1h',
  'jwt.issuer': 'gym-saas-api',
};
const config = { getOrThrow: (key: string) => CONFIG[key] } as unknown as ConfigService;
const tokens = new AccessTokenService(new JwtService({}), config);

function buildContext(authHeader?: string): ExecutionContext {
  const request = { headers: { authorization: authHeader }, user: undefined };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const guard = new JwtAuthGuard(tokens);

  it('returns true and sets request.user for a valid user token', () => {
    const payload = { sub: 'user-1', type: 'gym' as const, gymId: 'g1', roles: [], permissions: [] };
    const ctx = buildContext(`Bearer ${tokens.signUser(payload)}`);
    const request = ctx.switchToHttp().getRequest<Record<string, unknown>>();

    expect(guard.canActivate(ctx)).toBe(true);
    expect(request.user).toMatchObject(payload);
  });

  it('throws UnauthorizedException when no Authorization header', () => {
    expect(() => guard.canActivate(buildContext())).toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException when scheme is not Bearer', () => {
    expect(() => guard.canActivate(buildContext('Basic token'))).toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException for a malformed token', () => {
    expect(() => guard.canActivate(buildContext('Bearer bad-token'))).toThrow(UnauthorizedException);
  });

  it('rejects a system admin token', () => {
    const admin = tokens.signAdmin({ sub: 'a1', type: 'system_admin', email: 'a@x.com', sessionVersion: 0 });
    expect(() => guard.canActivate(buildContext(`Bearer ${admin}`))).toThrow(UnauthorizedException);
  });

  it('rejects the admin MFA step token', () => {
    expect(() => guard.canActivate(buildContext(`Bearer ${tokens.signAdminMfa('a1', 0)}`))).toThrow(UnauthorizedException);
  });
});
