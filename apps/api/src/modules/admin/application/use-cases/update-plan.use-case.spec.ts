import { UpdatePlanUseCase } from './update-plan.use-case';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';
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
const TX = { tx: true };
/** Runs the audit hook the use case gave the repository method (its last argument), as its transaction would. */
const runAuditHook = async (method: unknown) => {
  const mock = method as jest.Mock;
  const args = mock.mock.calls[0];
  await args[args.length - 1](TX, await mock.mock.results[0].value);
};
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
    expect(repo.updatePlan).toHaveBeenCalledWith('plan-1', { name: 'Growth' }, expect.any(Function));
    await runAuditHook(repo.updatePlan);
    expect(record).toHaveBeenCalledWith(actor, {
      action: 'PLAN_UPDATED',
      targetType: 'SAAS_PLAN',
      targetId: 'plan-1',
      before: expect.objectContaining({ priceMonthly: '999.00' }),
      after: expect.objectContaining({ changedFields: ['name'] }),
    }, TX);
    // Ids, statuses, dates and amounts only: no plan name in the entry.
    expect(JSON.stringify(record.mock.calls[0][1])).not.toMatch(/Starter|Growth/);
  });

  it('lists only the fields whose values change, though the console sends the whole form (BUG-0269)', async () => {
    const form = { name: 'Growth', priceMonthly: 1299, priceYearly: undefined, memberLimit: 100, isPopular: false, isActive: true, sortOrder: 1 };
    await useCase.execute('plan-1', form, actor);
    await runAuditHook(repo.updatePlan);
    expect(record.mock.calls[0][1].after.changedFields).toEqual(['name', 'priceMonthly']);
  });

  it('treats an unchanged Decimal price as unchanged', async () => {
    await useCase.execute('plan-1', { priceMonthly: 999 }, actor);
    await runAuditHook(repo.updatePlan);
    expect(record.mock.calls[0][1].after.changedFields).toEqual([]);
  });

  it('answers 404 PLAN_NOT_FOUND for an unknown plan and writes nothing', async () => {
    repo.findPlan.mockResolvedValue(null);

    await expect(useCase.execute('missing', { name: 'Growth' }, actor)).rejects.toMatchObject({ statusCode: 404, code: 'PLAN_NOT_FOUND' });
    expect(repo.updatePlan).not.toHaveBeenCalled();
    expect(audit.inTransaction).not.toHaveBeenCalled();
  });
});
