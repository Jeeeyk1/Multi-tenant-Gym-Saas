import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenService } from '../../../../common/auth/access-token.service';
import type { SystemAdminAuthUser } from '../../../../common/types/auth.types';

/**
 * Admin console routes. Accepts only admin access tokens (JWT_ADMIN_SECRET, aud "admin"), which
 * are issued after the password and the authenticator code. Gym and org tokens, and the
 * short-lived MFA step token, are refused with 401.
 */
@Injectable()
export class SystemAdminGuard implements CanActivate {
  constructor(private readonly tokens: AccessTokenService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request & { admin?: SystemAdminAuthUser }>();
    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) throw new UnauthorizedException();

    try {
      req.admin = this.tokens.verifyAdmin(auth.slice(7));
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
