import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { CacheService } from '../../../common/cache/cache.service';
import { PaymentRequiredError } from '../../../common/errors';
import { SubscriptionStatus } from '../../../common/enums';
import type { AuthenticatedUser } from '../../../common/types/auth.types';
import { AccessTokenService } from '../../../common/auth/access-token.service';
import { ALLOW_INACTIVE_SUBSCRIPTION } from './allow-inactive-subscription.decorator';

// Statuses that lock the gym. PAST_DUE is a grace window (still usable); a gym with no
// subscription at all (legacy / pre-billing) is left open — the lock is for the pay-first flow.
const LOCKED_STATUSES: string[] = [
  SubscriptionStatus.PENDING_PAYMENT,
  SubscriptionStatus.SUSPENDED,
  SubscriptionStatus.CANCELLED,
];
const STATUS_TTL_SECONDS = 30;

/**
 * Global guard. Decodes the JWT itself (so it needs no per-controller wiring) and blocks
 * gym-scoped requests with 402 when the gym's subscription is locked. The chat gateway applies it to
 * its socket events too (global guards don't run there); the caller is then the user verified when
 * the socket connected. Non-gym tokens,
 * missing/invalid tokens, and @AllowInactiveSubscription routes pass through.
 */
@Injectable()
export class SubscriptionStatusGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AccessTokenService,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowInactive = this.reflector.getAllAndOverride<boolean>(ALLOW_INACTIVE_SUBSCRIPTION, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (allowInactive) return true;

    // Chat socket events carry the user the gateway verified at connect; HTTP requests carry a bearer token.
    const user =
      context.getType() === 'ws'
        ? (context.switchToWs().getClient<{ data?: { user?: AuthenticatedUser } }>().data?.user ?? null)
        : this.decode(context.switchToHttp().getRequest<Request>());
    // Only gym-scoped callers are gated here. No/invalid token (admin tokens included) or org token → let the
    // real auth guard handle it.
    if (!user || user.type !== 'gym') return true;

    const status = await this.cache.wrap(`sub:status:${user.gymId}`, STATUS_TTL_SECONDS, () =>
      this.loadStatus(user.gymId),
    );

    if (LOCKED_STATUSES.includes(status)) {
      throw new PaymentRequiredError('This gym\'s subscription is not active');
    }
    return true;
  }

  private decode(request: Request): AuthenticatedUser | null {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) return null;
    try {
      return this.tokens.verifyUser(token);
    } catch {
      return null;
    }
  }

  private async loadStatus(gymId: string): Promise<string> {
    const gym = await this.prisma.gym.findUnique({ where: { id: gymId }, select: { organizationId: true } });
    if (!gym) return 'NONE';
    const sub = await this.prisma.subscription.findFirst({
      where: { organizationId: gym.organizationId },
      orderBy: { createdAt: 'desc' },
      select: { status: true },
    });
    return sub?.status ?? 'NONE';
  }
}
