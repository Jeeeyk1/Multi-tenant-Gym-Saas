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
 * gym-scoped requests with 402 when the gym's subscription is locked:
 * - gym tokens: the token's gym;
 * - organisation tokens on a route with `:gymId`: the gym in the URL (GymAccessGuard, which runs
 *   first, has already checked it belongs to their organisation). Organisation routes without a gym
 *   (billing, creating a gym) pass, so an owner can always pay.
 * The chat gateway applies it to its socket events too (global guards don't run there); the caller
 * is then the user verified when the socket connected. Missing/invalid tokens (admin tokens included)
 * and @AllowInactiveSubscription routes pass through.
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
    // No/invalid token (admin tokens included) → let the real auth guard handle it.
    const gymId = this.gymOf(user, context);
    if (!gymId) return true;

    const status = await this.cache.wrap(`sub:status:${gymId}`, STATUS_TTL_SECONDS, () => this.loadStatus(gymId));

    if (LOCKED_STATUSES.includes(status)) {
      throw new PaymentRequiredError('This gym\'s subscription is not active');
    }
    return true;
  }

  /** The gym whose subscription applies to this request, or null when none does. */
  private gymOf(user: AuthenticatedUser | null, context: ExecutionContext): string | null {
    if (!user) return null;
    if (user.type === 'gym') return user.gymId;
    if (user.type === 'org' && context.getType() === 'http') {
      const gymId = context.switchToHttp().getRequest<Request>().params?.gymId;
      return typeof gymId === 'string' && gymId ? gymId : null;
    }
    return null;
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
