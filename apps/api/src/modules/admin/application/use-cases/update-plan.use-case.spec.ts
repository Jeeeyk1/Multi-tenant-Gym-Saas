import { UpdatePlanUseCase } from './update-plan.use-case';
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
const repo = { findPlan: jest.fn(), updatePlan: jest.fn() } as unknown as jest.Mocked<AdminRepository>;

describe('UpdatePlanUseCase', () => {
  const useCase = new UpdatePlanUseCase(repo, audit);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findPlan.mockResolvedValue(plan as never);
    repo.updatePlan.mockResolvedValue({ ...plan, name: 'Growth' } as never);
  });

  it('updates a plan that exists', async () => {
    await expect(useCase.execute('plan-1', { name: 'Growth' }, actor)).resolves.toEqual({ ...plan, name: 'Growth' });
    expect(repo.updatePlan).toHaveBeenCalledWith('plan-1', { name: 'Growth' });
    expect(audit.recordAfter).toHaveBeenCalledWith(actor, {
      action: 'PLAN_UPDATED',
      targetType: 'SAAS_PLAN',
      targetId: 'plan-1',
      before: expect.objectContaining({ name: 'Starter' }),
      after: expect.objectContaining({ name: 'Growth', changedFields: ['name'] }),
    });
  });

  it('answers 404 PLAN_NOT_FOUND for an unknown plan and writes nothing', async () => {
    repo.findPlan.mockResolvedValue(null);

    await expect(useCase.execute('missing', { name: 'Growth' }, actor)).rejects.toMatchObject({ statusCode: 404, code: 'PLAN_NOT_FOUND' });
    expect(repo.updatePlan).not.toHaveBeenCalled();
    expect(audit.recordAfter).not.toHaveBeenCalled();
  });
});
