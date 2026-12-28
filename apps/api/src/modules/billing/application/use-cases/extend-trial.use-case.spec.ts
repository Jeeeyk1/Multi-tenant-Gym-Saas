import { ExtendTrialUseCase } from './extend-trial.use-case';
import type { BillingRepository } from '../../infrastructure/persistence/billing.repository';
import type { CacheService } from '../../../../common/cache/cache.service';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { SubscriptionStatus } from '../../../../common/enums';
import type { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';

const record = jest.fn().mockResolvedValue(undefined);
/** Like the real service: the hook writes the entry (built from the change's result when it is a function). */
const audit = {
  record,
  inTransaction: jest.fn((actor: unknown, entry: unknown) => (tx: unknown, result: unknown) =>
    record(actor, typeof entry === 'function' ? entry(result) : entry, tx),
  ),
} as unknown as jest.Mocked<AdminAuditService>;
const actor: AdminActor = { adminId: 'admin-1', ipSubject: '203.0.113.7' };

const billing = {
  getLatestSubscriptionByGym: jest.fn(),
  extendTrial: jest.fn(),
} as unknown as jest.Mocked<BillingRepository>;

const cache = { del: jest.fn() } as unknown as jest.Mocked<CacheService>;

const DAY = 24 * 60 * 60 * 1000;

describe('ExtendTrialUseCase', () => {
  let useCase: ExtendTrialUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ExtendTrialUseCase(billing, cache, audit);
  });

  it('throws when the gym has no subscription', async () => {
    billing.getLatestSubscriptionByGym.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', 7, actor)).rejects.toThrow(NotFoundError);
  });

  it('refuses to extend an ACTIVE subscription', async () => {
    billing.getLatestSubscriptionByGym.mockResolvedValue({
      id: 'sub-1',
      status: SubscriptionStatus.ACTIVE,
      currentPeriodEnd: new Date(Date.now() + 30 * DAY),
      organizationId: 'org-1',
    } as never);
    await expect(useCase.execute('gym-1', 7, actor)).rejects.toThrow(ConflictError);
  });

  it('extends a running trial from its current end date and busts the cache', async () => {
    const end = new Date(Date.now() + 5 * DAY);
    billing.getLatestSubscriptionByGym.mockResolvedValue({
      id: 'sub-1',
      status: SubscriptionStatus.TRIALING,
      currentPeriodEnd: end,
      organizationId: 'org-1',
    } as never);
    billing.extendTrial.mockResolvedValue(['gym-1'] as never);

    const { trialEndsAt } = await useCase.execute('gym-1', 7, actor);

    // 5 days remaining + 7 more ≈ 12 days out
    expect(trialEndsAt.getTime()).toBeGreaterThan(Date.now() + 11 * DAY);
    expect(billing.extendTrial).toHaveBeenCalledWith('sub-1', 'org-1', trialEndsAt, expect.any(Function));
    expect(audit.inTransaction).toHaveBeenCalledWith(actor, {
      action: 'TRIAL_EXTENDED',
      targetType: 'SUBSCRIPTION',
      targetId: 'sub-1',
      before: expect.objectContaining({ status: SubscriptionStatus.TRIALING }),
      after: expect.objectContaining({ status: SubscriptionStatus.TRIALING, periodEnd: trialEndsAt, gymId: 'gym-1', additionalDays: 7 }),
    });
    expect(cache.del).toHaveBeenCalledWith('sub:status:gym-1');
  });

  it('reopens a lapsed trial from now, not from the past end date', async () => {
    billing.getLatestSubscriptionByGym.mockResolvedValue({
      id: 'sub-1',
      status: SubscriptionStatus.PENDING_PAYMENT,
      currentPeriodEnd: new Date(Date.now() - 3 * DAY), // already lapsed
      organizationId: 'org-1',
    } as never);
    billing.extendTrial.mockResolvedValue(['gym-1'] as never);

    const { trialEndsAt } = await useCase.execute('gym-1', 7, actor);

    // fresh 7-day window from now, not 7 days after a past date
    expect(trialEndsAt.getTime()).toBeGreaterThan(Date.now() + 6 * DAY);
  });
});
