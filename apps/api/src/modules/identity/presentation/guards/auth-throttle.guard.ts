import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';
import { ClientIpService } from '../../../../common/rate-limiter/client-ip.service';
import { ipRateLimitSubject } from '../../../../common/rate-limiter/ip-subject';

export const DEFAULT_AUTH_THROTTLE_LIMIT = 10; // attempts per window
const WINDOW_SECONDS = 60;
const AUTH_THROTTLE_LIMIT = 'auth-throttle:limit';

/**
 * Per-IP fixed-window throttle (an IPv6 client counts by its /64) for brute-force-sensitive auth routes (login,
 * password reset). Backed by the shared Redis `RateLimiterService`, so the limit
 * is enforced across all PM2 workers — an in-memory throttler would count per
 * worker and let 2× through. Each route handler gets its own bucket, keyed by the
 * controller and method rather than the request path, so a variant spelling of the
 * path (case, trailing slash) can never open a fresh bucket.
 *
 * Apply with `@AuthThrottle()` (default limit) or `@AuthThrottle(30)` for routes
 * real clients call often, such as token refresh.
 */
@Injectable()
export class AuthThrottleGuard implements CanActivate {
  constructor(
    private readonly rateLimiter: RateLimiterService,
    private readonly clientIp: ClientIpService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const limit =
      this.reflector.getAllAndOverride<number | undefined>(AUTH_THROTTLE_LIMIT, [
        context.getHandler(),
        context.getClass(),
      ]) ?? DEFAULT_AUTH_THROTTLE_LIMIT;

    const key = `throttle:auth:${routeKey(context)}:${ipRateLimitSubject(this.clientIp.resolve(req))}`;
    const withinLimit = await this.rateLimiter.hit(key, limit, WINDOW_SECONDS);
    if (!withinLimit) {
      throw new HttpException(
        'Too many attempts. Please wait a minute and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}

/** The handler the request reached, e.g. `AuthController.gymLogin`. Independent of the path's spelling. */
function routeKey(context: ExecutionContext): string {
  return `${context.getClass().name}.${context.getHandler().name}`;
}

/** Per-IP throttle for a public auth route: `limit` attempts per minute. */
export const AuthThrottle = (limit = DEFAULT_AUTH_THROTTLE_LIMIT) =>
  applyDecorators(SetMetadata(AUTH_THROTTLE_LIMIT, limit), UseGuards(AuthThrottleGuard));
