import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AccessTokenService } from '../auth/access-token.service';

/**
 * Validates the Bearer JWT on every protected route.
 *
 * On success: attaches the decoded payload to request.user as AuthenticatedUser.
 * On failure: throws UnauthorizedException (401).
 *
 * Accepts user tokens only (gym and org, aud "app"). System admin tokens are signed with a
 * different secret and audience and are refused here; admin routes use SystemAdminGuard.
 *
 * @example
 * @Get()
 * @UseGuards(JwtAuthGuard)
 * getResource(@CurrentUser() user: AuthenticatedUser) { ... }
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly tokens: AccessTokenService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException('No token provided');
    }

    try {
      request.user = this.tokens.verifyUser(token);
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  private extractToken(request: Request): string | null {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? (token ?? null) : null;
  }
}
