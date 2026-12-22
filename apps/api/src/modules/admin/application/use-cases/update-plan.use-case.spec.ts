import { UpdatePlanUseCase } from './update-plan.use-case';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';

const repo = { findPlan: jest.fn(), updatePlan: jest.fn() } as unknown as jest.Mocked<AdminRepository>;

describe('UpdatePlanUseCase', () => {
  const useCase = new UpdatePlanUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findPlan.mockResolvedValue({ id: 'plan-1' } as never);
    repo.updatePlan.mockResolvedValue({ id: 'plan-1', name: 'Growth' } as never);
  });

  it('updates a plan that exists', async () => {
    await expect(useCase.execute('plan-1', { name: 'Growth' })).resolves.toEqual({ id: 'plan-1', name: 'Growth' });
    expect(repo.updatePlan).toHaveBeenCalledWith('plan-1', { name: 'Growth' });
  });

  it('answers 404 PLAN_NOT_FOUND for an unknown plan and writes nothing', async () => {
    repo.findPlan.mockResolvedValue(null);

    await expect(useCase.execute('missing', { name: 'Growth' })).rejects.toMatchObject({ statusCode: 404, code: 'PLAN_NOT_FOUND' });
    expect(repo.updatePlan).not.toHaveBeenCalled();
  });
});
