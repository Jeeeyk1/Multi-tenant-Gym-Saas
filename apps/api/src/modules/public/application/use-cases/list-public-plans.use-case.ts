import { Injectable } from '@nestjs/common';
import { CacheService } from '../../../../common/cache/cache.service';
import { PublicRepository } from '../../infrastructure/persistence/public.repository';

/** A marketing card on the landing page (`saas_plans`, not the billing tiers in `plans`). */
export interface PublicPlan {
  id: string;
  name: string;
  description: string | null;
  /** Decimal as a string, the same as Prisma's JSON output, so cached and fresh reads match. */
  priceMonthly: string;
  priceYearly: string | null;
  memberLimit: number | null;
  features: unknown;
  isPopular: boolean;
}

// Read by every landing page render and every landing chat message. Admins change plans rarely,
// so a short TTL with no explicit invalidation (as for resolve-code): edits show within a minute.
export const PUBLIC_PLANS_CACHE_KEY = 'public:saas-plans';
export const PUBLIC_PLANS_TTL_SECONDS = 60;

/** Active landing-page plans in display order; shared by GET /public/plans and the landing chat. */
@Injectable()
export class ListPublicPlansUseCase {
  constructor(
    private readonly repo: PublicRepository,
    private readonly cache: CacheService,
  ) {}

  execute(): Promise<PublicPlan[]> {
    return this.cache.wrap(PUBLIC_PLANS_CACHE_KEY, PUBLIC_PLANS_TTL_SECONDS, () => this.load());
  }

  private async load(): Promise<PublicPlan[]> {
    const plans = await this.repo.listActivePlans();
    return plans.map((plan) => ({
      ...plan,
      priceMonthly: plan.priceMonthly.toString(),
      priceYearly: plan.priceYearly?.toString() ?? null,
    }));
  }
}
