import { GetAiUsageUseCase } from './get-ai-usage.use-case';
import { Permission } from '../../../../common/enums';
import type { AiAllowanceService } from '../../../ai-usage/application/ai-allowance.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const allowance = {
  assistantUsage: jest.fn(),
  memberPool: jest.fn(),
} as unknown as jest.Mocked<AiAllowanceService>;

const caller = (permissions: string[]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});

const assistant = { used: 3, limit: 40, remaining: 37 };
const pool = { used: 120, limit: 1000 };

describe('GetAiUsageUseCase', () => {
  const useCase = new GetAiUsageUseCase(allowance);

  beforeEach(() => {
    jest.clearAllMocks();
    allowance.assistantUsage.mockResolvedValue(assistant as never);
    allowance.memberPool.mockResolvedValue(pool as never);
  });

  it('shows the members pool and revenue questions to someone with reports.view', async () => {
    const user = caller([Permission.INSIGHTS_QUERY, Permission.REPORTS_VIEW]);

    await expect(useCase.execute('gym-1', user)).resolves.toEqual({ assistant, members: pool, canAskRevenue: true });
    expect(allowance.assistantUsage).toHaveBeenCalledWith('gym-1', user);
    expect(allowance.memberPool).toHaveBeenCalledWith('gym-1');
  });

  it('hides the members pool (a cost figure) from staff without reports.view', async () => {
    await expect(useCase.execute('gym-1', caller([Permission.INSIGHTS_QUERY]))).resolves.toEqual({
      assistant,
      members: null,
      canAskRevenue: false,
    });
    expect(allowance.memberPool).not.toHaveBeenCalled();
  });

  it('gives an org owner everything', async () => {
    const owner: AuthenticatedUser = { sub: 'owner-1', type: 'org', organizationId: 'org-1', orgRole: 'OWNER' };

    await expect(useCase.execute('gym-1', owner)).resolves.toMatchObject({ members: pool, canAskRevenue: true });
  });

  it('refuses a caller without insights.query, and another gym', async () => {
    await expect(useCase.execute('gym-1', caller([Permission.REPORTS_VIEW]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', caller([Permission.INSIGHTS_QUERY]))).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
    expect(allowance.assistantUsage).not.toHaveBeenCalled();
  });
});
