import type { Request } from 'express';
import type { ClientIpService } from '../../../common/rate-limiter/client-ip.service';
import { ipRateLimitSubject } from '../../../common/rate-limiter/ip-subject';
import type { SystemAdminAuthUser } from '../../../common/types/auth.types';

/** The system admin making a change, as the audit log records them. */
export interface AdminActor {
  /** From the verified admin token (SystemAdminGuard), never from a request body. */
  adminId: string;
  /** IPv4 address or IPv6 /64, as the rate limits count it. */
  ipSubject: string;
}

/** The actor of a request that passed SystemAdminGuard. */
export function adminActorFrom(req: Request & { admin: SystemAdminAuthUser }, clientIp: ClientIpService): AdminActor {
  return { adminId: req.admin.sub, ipSubject: ipRateLimitSubject(clientIp.resolve(req)) };
}
