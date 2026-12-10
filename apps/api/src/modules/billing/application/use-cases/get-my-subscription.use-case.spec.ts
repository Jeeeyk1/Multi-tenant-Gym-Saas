import { GetMySubscriptionUseCase } from './get-my-subscription.use-case';
import { Permission } from '../../../../common/enums';
import type { ConfigService } from '@nestjs/config';
import type { BillingRepository } from '../../infrastructure/persistence/billing.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  getOrgIdByGym: jest.fn(),
  getSubscriptionByOrg: jest.fn(),
  getCurrentInvoiceByOrg: jest.fn(),
} as unknown as jest.Mocked<BillingRepository>;

const settings: Record<string, string | undefined> = {};
const config = { get: jest.fn((key: string) => settings[key]) } as unknown as ConfigService;

const owner = (permissions: string[] = [Permission.BILLING_MANAGE]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['OWNER'],
  permissions,
});

describe('GetMySubscriptionUseCase', () => {
  const useCase = new GetMySubscriptionUseCase(repo, config);

  beforeEach(() => {
    jest.clearAllMocks();
    delete settings.BILLING_GCASH;
    delete settings.BILLING_BANK;
    repo.getOrgIdByGym.mockResolvedValue({ organizationId: 'org-1' } as never);
    repo.getSubscriptionByOrg.mockResolvedValue({ id: 'sub-1', status: 'ACTIVE' } as never);
    repo.getCurrentInvoiceByOrg.mockResolvedValue({ id: 'inv-1' } as never);
  });

  it("returns the gym's organization subscription, current invoice and payment details", async () => {
    settings.BILLING_GCASH = '0917 000 0000';
    settings.BILLING_BANK = 'Bank 123';

    const result = await useCase.execute('gym-1', owner());

    expect(repo.getOrgIdByGym).toHaveBeenCalledWith('gym-1');
    expect(repo.getSubscriptionByOrg).toHaveBeenCalledWith('org-1');
    expect(repo.getCurrentInvoiceByOrg).toHaveBeenCalledWith('org-1');
    expect(result).toEqual({
      subscription: { id: 'sub-1', status: 'ACTIVE' },
      invoice: { id: 'inv-1' },
      paymentInstructions: { gcash: '0917 000 0000', bank: 'Bank 123', note: expect.any(String) },
    });
  });

  it('shows null payment details when none are configured', async () => {
    const result = await useCase.execute('gym-1', owner());
    expect(result.paymentInstructions).toMatchObject({ gcash: null, bank: null });
  });

  it('answers not found when the gym or its subscription is missing', async () => {
    repo.getOrgIdByGym.mockResolvedValueOnce(null);
    await expect(useCase.execute('gym-1', owner())).rejects.toMatchObject({ code: 'GYM_NOT_FOUND' });

    repo.getSubscriptionByOrg.mockResolvedValueOnce(null);
    await expect(useCase.execute('gym-1', owner())).rejects.toMatchObject({ code: 'SUBSCRIPTION_NOT_FOUND' });
    expect(repo.getCurrentInvoiceByOrg).not.toHaveBeenCalled();
  });

  it('refuses staff without billing.manage, and another gym', async () => {
    await expect(useCase.execute('gym-1', owner([Permission.REPORTS_VIEW]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', owner())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.getOrgIdByGym).not.toHaveBeenCalled();
  });
});
