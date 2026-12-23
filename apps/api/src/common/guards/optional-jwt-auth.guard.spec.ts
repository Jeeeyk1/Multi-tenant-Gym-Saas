import { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';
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

function buildContext(authHeader?: string) {
  const request: { headers: { authorization?: string }; user?: unknown } = { headers: { authorization: authHeader } };
  const ctx = { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
  return { ctx, request };
}

describe('OptionalJwtAuthGuard', () => {
  const guard = new OptionalJwtAuthGuard(tokens);

  it('passes without a session when there is no Authorization header', () => {
    const { ctx, request } = buildContext();
    expect(guard.canActivate(ctx)).toBe(true);
    expect(request.user).toBeUndefined();
  });

  it('sets the session for a valid user token', () => {
    const payload = { sub: 'user-1', type: 'gym' as const, gymId: 'g1', roles: [], permissions: [] };
    const { ctx, request } = buildContext(`Bearer ${tokens.signUser(payload)}`);
    expect(guard.canActivate(ctx)).toBe(true);
    expect(request.user).toMatchObject(payload);
  });

  it.each([
    ['a malformed token', 'Bearer bad-token'],
    ['another scheme', 'Basic abc'],
    ['an admin token', `Bearer ${tokens.signAdmin({ sub: 'a1', type: 'system_admin', email: 'a@x.com', sessionVersion: 0 })}`],
  ])('refuses %s instead of treating it as signed out', (_label, header) => {
    expect(() => guard.canActivate(buildContext(header).ctx)).toThrow(
      expect.objectContaining({ code: 'SESSION_INVALID', statusCode: 401 }),
    );
  });
});
