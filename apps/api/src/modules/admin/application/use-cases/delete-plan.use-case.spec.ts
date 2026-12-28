import { DeletePlanUseCase } from './delete-plan.use-case';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import type { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';

const audit = {
  record: jest.fn().mockResolvedValue(undefined),
  recordAfter: jest.fn().mockResolvedValue(undefined),
  inTransaction: jest.fn((_actor: unknown, entry: unknown) => Object.assign(jest.fn().mockResolvedValue(undefined), { entry })),
} as unknown as jest.Mocked<AdminAuditService>;
const actor: AdminActor = { adminId: 'admin-1', ipSubject: '203.0.113.7' };

const plan = { id: 'plan-1', name: 'Starter', priceMonthly: '999.00', priceYearly: null, memberLimit: 100, isPopular: false, isActive: true, sortOrder: 1 };
const repo = { findPlan: jest.fn(), deletePlan: jest.fn() } as unknown as jest.Mocked<AdminRepository>;

describe('DeletePlanUseCase', () => {
  const useCase = new DeletePlanUseCase(repo, audit);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findPlan.mockResolvedValue(plan as never);
  });

  it('deletes a plan that exists', async () => {
    await useCase.execute('plan-1', actor);
    expect(repo.deletePlan).toHaveBeenCalledWith('plan-1');
    expect(audit.recordAfter).toHaveBeenCalledWith(actor, {
      action: 'PLAN_DELETED',
      targetType: 'SAAS_PLAN',
      targetId: 'plan-1',
      before: expect.objectContaining({ name: 'Starter', priceMonthly: '999.00', isActive: true }),
    });
  });

  it('answers 404 PLAN_NOT_FOUND for a plan that is already gone', async () => {
    repo.findPlan.mockResolvedValue(null);

    await expect(useCase.execute('plan-1', actor)).rejects.toMatchObject({ statusCode: 404, code: 'PLAN_NOT_FOUND' });
    expect(repo.deletePlan).not.toHaveBeenCalled();
    expect(audit.recordAfter).not.toHaveBeenCalled();
  });
});
