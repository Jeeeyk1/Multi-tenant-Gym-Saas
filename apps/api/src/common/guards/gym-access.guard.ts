import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AccessTokenService } from '../auth/access-token.service';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../cache/cache.service';
import { ForbiddenError } from '../errors';
import type { AuthenticatedUser } from '../types/auth.types';

// A gym never changes organization, so this mapping is effectively immutable —
// cache it long enough to keep the org-token path off the DB on the hot path.
const GYM_ORG_TTL_SECONDS = 300;

/**
 * Global guard enforcing multi-tenant isolation on every gym-scoped route
 * (any route carrying a `:gymId` param). It decodes the JWT itself, so it needs
 * no per-controller wiring and does not depend on JwtAuthGuard having run first.
 *
 * - gym token    → the token's gymId must equal the `:gymId` in the URL.
 * - org token    → the `:gymId` must belong to the caller's organization.
 * - no `:gymId` param, or no/invalid token → pass through (the route isn't
 *   gym-scoped, or JwtAuthGuard will reject the request with 401).
 *
 * Only user tokens verify here. A system admin token fails verification (own secret and
 * audience), so it is treated as no token and JwtAuthGuard returns 401. Admin access to gym
 * data goes through the audited /admin/* routes.
 *
 * This makes tenant isolation a property of the route rather than something each
 * use case must remember to enforce with assertGymAccess (which is kept as
 * defense-in-depth). In particular it closes the org-token bypass, where an
 * organization token slipped past the per-use-case checks that only guarded
 * `type === 'gym'`.
 */
@Injectable()
export class GymAccessGuard implements CanActivate {
  constructor(
    private readonly tokens: AccessTokenService,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const gymId = request.params?.gymId;
    if (!gymId) return true; // not a gym-scoped route

    const user = this.decode(request);
    if (!user) return true; // no/invalid token — let JwtAuthGuard return 401

    switch (user.type) {
      case 'gym':
        if (user.gymId !== gymId) throw denied();
        return true;

      case 'org': {
        if (!user.organizationId) throw denied();
        const ownerOrg = await this.cache.wrap(`gym:org:${gymId}`, GYM_ORG_TTL_SECONDS, () =>
          this.loadGymOrg(gymId),
        );
        if (ownerOrg !== user.organizationId) throw denied();
        return true;
      }

      default:
        // Unknown token shape — deny rather than risk a leak.
        throw denied();
    }
  }

  private decode(request: Request): AuthenticatedUser | null {
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) return null;
    try {
      return this.tokens.verifyUser(token);
    } catch {
      return null;
    }
  }

  /** Returns the owning organizationId, or '' when the gym does not exist (denied). */
  private async loadGymOrg(gymId: string): Promise<string> {
    const gym = await this.prisma.gym.findUnique({
      where: { id: gymId },
      select: { organizationId: true },
    });
    return gym?.organizationId ?? '';
  }
}

function denied(): ForbiddenError {
  return new ForbiddenError('Access denied to this gym', 'GYM_ACCESS_DENIED');
}
