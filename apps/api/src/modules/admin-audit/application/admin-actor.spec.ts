import type { Request } from 'express';
import { adminActorFrom } from './admin-actor';
import type { ClientIpService } from '../../../common/rate-limiter/client-ip.service';
import type { SystemAdminAuthUser } from '../../../common/types/auth.types';

const req = { admin: { sub: 'admin-1' } } as unknown as Request & { admin: SystemAdminAuthUser };
const resolving = (ip: string) => ({ resolve: () => ip }) as unknown as ClientIpService;

describe('adminActorFrom', () => {
  it('takes the admin id from the verified token', () => {
    expect(adminActorFrom(req, resolving('203.0.113.7'))).toEqual({ adminId: 'admin-1', ipSubject: '203.0.113.7' });
  });

  it('stores an IPv6 client as its /64', () => {
    expect(adminActorFrom(req, resolving('2001:db8:abcd:12:ffff::1')).ipSubject).toBe('2001:db8:abcd:12::/64');
  });

  it.each(['unknown', '', 'x'.repeat(500)])('stores null for %p, which is not an IP', (ip) => {
    expect(adminActorFrom(req, resolving(ip)).ipSubject).toBeNull();
  });
});
