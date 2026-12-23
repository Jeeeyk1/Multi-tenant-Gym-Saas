import { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import { AccessTokenRejectedError, AccessTokenService } from './access-token.service';
import type { GymAuthUser, OrgAuthUser, SystemAdminAuthUser } from '../types/auth.types';

const CONFIG: Record<string, string> = {
  'jwt.accessSecret': 'user-secret-user-secret-user-secret-0001',
  'jwt.accessExpiresIn': '15m',
  'jwt.adminSecret': 'admin-secret-admin-secret-admin-secret-01',
  'jwt.adminExpiresIn': '1h',
  'jwt.issuer': 'gym-saas-api',
};

function makeService(overrides: Record<string, string> = {}) {
  const values = { ...CONFIG, ...overrides };
  const config = { getOrThrow: (key: string) => values[key] } as unknown as ConfigService;
  return new AccessTokenService(new JwtService({}), config);
}

const gymUser: GymAuthUser = { sub: 'u1', type: 'gym', gymId: 'g1', roles: ['STAFF'], permissions: ['members.view'] };
const orgUser: OrgAuthUser = { sub: 'u2', type: 'org', organizationId: 'o1', orgRole: 'OWNER' };
const admin: SystemAdminAuthUser = { sub: 'a1', type: 'system_admin', email: 'admin@example.com', sessionVersion: 0 };

function claims(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
}

describe('AccessTokenService', () => {
  const service = makeService();

  it('signs user tokens with aud "app", iss, and verifies them', () => {
    const token = service.signUser(gymUser);
    expect(claims(token)).toMatchObject({ aud: 'app', iss: 'gym-saas-api', sub: 'u1', type: 'gym' });
    expect(service.verifyUser(token)).toMatchObject(gymUser);
    expect(service.verifyUser(service.signUser(orgUser))).toMatchObject(orgUser);
  });

  it('re-signs a payload read from an older token without carrying its claims over', () => {
    const first = service.verifyUser(service.signUser(gymUser));
    expect(() => service.signUser(first)).not.toThrow();
  });

  it('signs admin tokens with aud "admin" and the admin secret', () => {
    const token = service.signAdmin(admin);
    expect(claims(token)).toMatchObject({ aud: 'admin', iss: 'gym-saas-api', type: 'system_admin' });
    expect(service.verifyAdmin(token)).toMatchObject(admin);
  });

  it('refuses an admin token where a user token is expected, and the reverse', () => {
    expect(() => service.verifyUser(service.signAdmin(admin))).toThrow(AccessTokenRejectedError);
    expect(() => service.verifyAdmin(service.signUser(gymUser))).toThrow(AccessTokenRejectedError);
  });

  it('refuses the MFA step token everywhere except verifyAdminMfa', () => {
    const mfa = service.signAdminMfa('a1', 3);
    expect(claims(mfa)).toMatchObject({ aud: 'admin-mfa', sub: 'a1', type: 'admin_mfa', sessionVersion: 3 });
    expect(service.verifyAdminMfa(mfa)).toMatchObject({ sub: 'a1', type: 'admin_mfa', sessionVersion: 3 });
    expect(() => service.verifyAdmin(mfa)).toThrow(AccessTokenRejectedError);
    expect(() => service.verifyUser(mfa)).toThrow(AccessTokenRejectedError);
    expect(() => service.verifyAdminMfa(service.signAdmin(admin))).toThrow(AccessTokenRejectedError);
  });

  it('refuses a user-secret token that claims to be an admin', () => {
    const jwt = new JwtService({});
    const forged = jwt.sign({ ...admin }, {
      secret: CONFIG['jwt.accessSecret'], audience: 'admin', issuer: 'gym-saas-api',
    });
    expect(() => service.verifyAdmin(forged)).toThrow(AccessTokenRejectedError);
  });

  it('refuses tokens without aud or iss (issued before this change)', () => {
    const jwt = new JwtService({});
    const legacy = jwt.sign({ ...gymUser }, { secret: CONFIG['jwt.accessSecret'] });
    expect(() => service.verifyUser(legacy)).toThrow(AccessTokenRejectedError);
    const otherIssuer = jwt.sign({ ...gymUser }, { secret: CONFIG['jwt.accessSecret'], audience: 'app', issuer: 'someone-else' });
    expect(() => service.verifyUser(otherIssuer)).toThrow(AccessTokenRejectedError);
  });

  it('refuses a user-audience token whose type is not gym or org', () => {
    const jwt = new JwtService({});
    const odd = jwt.sign({ sub: 'x', type: 'system_admin' }, {
      secret: CONFIG['jwt.accessSecret'], audience: 'app', issuer: 'gym-saas-api',
    });
    expect(() => service.verifyUser(odd)).toThrow(AccessTokenRejectedError);
  });

  it('pins HS256: an unsigned (alg none) token is refused', () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify({ ...gymUser, aud: 'app', iss: 'gym-saas-api' })).toString('base64url');
    expect(() => service.verifyUser(`${header}.${body}.`)).toThrow(AccessTokenRejectedError);
  });

  it('refuses an expired token', () => {
    const shortLived = makeService({ 'jwt.accessExpiresIn': '-10s' });
    expect(() => shortLived.verifyUser(shortLived.signUser(gymUser))).toThrow(AccessTokenRejectedError);
  });
});
