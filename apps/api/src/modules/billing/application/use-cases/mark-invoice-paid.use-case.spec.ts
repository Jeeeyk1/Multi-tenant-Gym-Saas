import { MarkInvoicePaidUseCase } from './mark-invoice-paid.use-case';
import type { BillingRepository } from '../../infrastructure/persistence/billing.repository';
import type { CacheService } from '../../../../common/cache/cache.service';
import { InvoiceStatus } from '../../../../common/enums';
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

const repo = {
  findInvoiceById: jest.fn(),
  markInvoicePaid: jest.fn(),
} as unknown as jest.Mocked<BillingRepository>;
const cache = { del: jest.fn() } as unknown as jest.Mocked<CacheService>;

describe('MarkInvoicePaidUseCase', () => {
  let useCase: MarkInvoicePaidUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new MarkInvoicePaidUseCase(repo, cache, audit);
  });

  it('marks the invoice paid, activates, and busts the status cache for every gym in the org', async () => {
    repo.findInvoiceById.mockResolvedValue({ id: 'inv-1', organizationId: 'org-1', subscriptionId: 'sub-1', status: InvoiceStatus.AWAITING_VERIFICATION } as never);
    repo.markInvoicePaid.mockResolvedValue({ invoice: { id: 'inv-1', status: 'PAID', organizationId: 'org-1' }, gymIds: ['gym-1', 'gym-2'] } as never);

    await useCase.execute('inv-1', actor);

    expect(repo.markInvoicePaid).toHaveBeenCalledWith('inv-1', 'sub-1', 'admin-1', expect.any(Function));
    expect(audit.inTransaction).toHaveBeenCalledWith(actor, expect.objectContaining({
      action: 'INVOICE_VERIFIED',
      targetType: 'INVOICE',
      targetId: 'inv-1',
      after: expect.objectContaining({ status: InvoiceStatus.PAID }),
    }));
    expect(cache.del).toHaveBeenCalledWith('sub:status:gym-1');
    expect(cache.del).toHaveBeenCalledWith('sub:status:gym-2');
  });

  it('writes no admin audit entry when paid without an admin (a gateway)', async () => {
    repo.findInvoiceById.mockResolvedValue({ id: 'inv-1', organizationId: 'org-1', subscriptionId: 'sub-1', status: InvoiceStatus.OPEN } as never);
    repo.markInvoicePaid.mockResolvedValue({ invoice: { id: 'inv-1', status: 'PAID', organizationId: 'org-1' }, gymIds: [] } as never);

    await useCase.execute('inv-1');

    expect(repo.markInvoicePaid).toHaveBeenCalledWith('inv-1', 'sub-1', undefined, undefined);
    expect(audit.inTransaction).not.toHaveBeenCalled();
  });

  it('is idempotent — an already-paid invoice is a no-op', async () => {
    repo.findInvoiceById.mockResolvedValue({ id: 'inv-1', organizationId: 'org-1', subscriptionId: 'sub-1', status: InvoiceStatus.PAID } as never);

    const result = await useCase.execute('inv-1');

    expect(result).toEqual({ id: 'inv-1', status: InvoiceStatus.PAID });
    expect(repo.markInvoicePaid).not.toHaveBeenCalled();
  });

  it('refuses a VOID invoice without touching the subscription', async () => {
    repo.findInvoiceById.mockResolvedValue({ id: 'inv-1', organizationId: 'org-1', subscriptionId: 'sub-1', status: InvoiceStatus.VOID } as never);

    await expect(useCase.execute('inv-1', actor)).rejects.toMatchObject({ code: 'INVOICE_NOT_PAYABLE' });
    expect(repo.markInvoicePaid).not.toHaveBeenCalled();
  });

  it('answers paid when a concurrent verify won the conditional update', async () => {
    repo.findInvoiceById
      .mockResolvedValueOnce({ id: 'inv-1', organizationId: 'org-1', subscriptionId: 'sub-1', status: InvoiceStatus.AWAITING_VERIFICATION } as never)
      .mockResolvedValueOnce({ id: 'inv-1', organizationId: 'org-1', subscriptionId: 'sub-1', status: InvoiceStatus.PAID } as never);
    repo.markInvoicePaid.mockResolvedValue(null as never);

    const result = await useCase.execute('inv-1', actor);

    expect(result).toEqual({ id: 'inv-1', status: InvoiceStatus.PAID });
    expect(cache.del).not.toHaveBeenCalled();
  });

  it('refuses when the invoice was voided between the check and the update', async () => {
    repo.findInvoiceById
      .mockResolvedValueOnce({ id: 'inv-1', organizationId: 'org-1', subscriptionId: 'sub-1', status: InvoiceStatus.OPEN } as never)
      .mockResolvedValueOnce({ id: 'inv-1', organizationId: 'org-1', subscriptionId: 'sub-1', status: InvoiceStatus.VOID } as never);
    repo.markInvoicePaid.mockResolvedValue(null as never);

    await expect(useCase.execute('inv-1')).rejects.toMatchObject({ code: 'INVOICE_NOT_PAYABLE' });
  });

  it('throws when the invoice does not exist', async () => {
    repo.findInvoiceById.mockResolvedValue(null);
    await expect(useCase.execute('missing')).rejects.toMatchObject({ code: 'INVOICE_NOT_FOUND' });
  });
});
