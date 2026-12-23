import { CanActivate, ExecutionContext, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenService } from '../../../../common/auth/access-token.service';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import type { SystemAdminAuthUser } from '../../../../common/types/auth.types';

/**
 * Admin console routes. Accepts only admin access tokens (JWT_ADMIN_SECRET, aud "admin"), which
 * are issued after the password and the authenticator code. Gym and org tokens, and the
 * short-lived MFA step token, are refused with 401.
 *
 * Each request also reads the admin's row by primary key: the token is refused once the admin is
 * removed or deactivated, or once their session_version moved on (password, email or authenticator
 * changed; see migration 0077). No cache, so those changes apply on the next request.
 */
@Injectable()
export class SystemAdminGuard implements CanActivate {
  private readonly logger = new Logger(SystemAdminGuard.name);

  constructor(
    private readonly tokens: AccessTokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { admin?: SystemAdminAuthUser }>();
    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) throw new UnauthorizedException();

    let admin: SystemAdminAuthUser;
    try {
      admin = this.tokens.verifyAdmin(auth.slice(7));
    } catch {
      throw new UnauthorizedException();
    }

    const row = await this.prisma.systemAdmin.findUnique({
      where: { id: admin.sub },
      select: { isActive: true, sessionVersion: true },
    });
    if (!row || !row.isActive || row.sessionVersion !== admin.sessionVersion) {
      this.logger.warn(`admin token refused admin=${admin.sub}: ${!row ? 'no such admin' : !row.isActive ? 'inactive' : 'session ended'}`);
      throw new UnauthorizedException();
    }

    req.admin = admin;
    return true;
  }
}
