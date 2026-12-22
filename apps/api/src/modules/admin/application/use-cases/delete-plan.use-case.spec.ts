import { DeletePlanUseCase } from './delete-plan.use-case';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';

const repo = { findPlan: jest.fn(), deletePlan: jest.fn() } as unknown as jest.Mocked<AdminRepository>;

describe('DeletePlanUseCase', () => {
  const useCase = new DeletePlanUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findPlan.mockResolvedValue({ id: 'plan-1' } as never);
  });

  it('deletes a plan that exists', async () => {
    await useCase.execute('plan-1');
    expect(repo.deletePlan).toHaveBeenCalledWith('plan-1');
  });

  it('answers 404 PLAN_NOT_FOUND for a plan that is already gone', async () => {
    repo.findPlan.mockResolvedValue(null);

    await expect(useCase.execute('plan-1')).rejects.toMatchObject({ statusCode: 404, code: 'PLAN_NOT_FOUND' });
    expect(repo.deletePlan).not.toHaveBeenCalled();
  });
});
