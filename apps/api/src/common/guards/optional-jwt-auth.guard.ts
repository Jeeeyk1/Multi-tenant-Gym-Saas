import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AccessTokenService } from '../auth/access-token.service';
import { UnauthorizedError } from '../errors';

const invalidSession = () => new UnauthorizedError('Your session has expired. Sign in again or sign out.', 'SESSION_INVALID');

/**
 * For public routes that behave differently when the caller is signed in (e.g. accepting a staff
 * invitation refuses a session for a different account).
 *
 * - No Authorization header: passes, `request.user` stays undefined.
 * - A valid Bearer user token: passes with `request.user` set, as JwtAuthGuard would.
 * - Any other Authorization header (expired, malformed, admin token): 401, so a stale session is never
 *   silently treated as "signed out". `401 SESSION_INVALID`: the client refreshes or signs out and tries again.
 */
@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(private readonly tokens: AccessTokenService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers.authorization;
    if (header === undefined || header === '') return true;

    const [type, token] = header.split(' ');
    if (type !== 'Bearer' || !token) throw invalidSession();
    try {
      request.user = this.tokens.verifyUser(token);
      return true;
    } catch {
      throw invalidSession();
    }
  }
}
