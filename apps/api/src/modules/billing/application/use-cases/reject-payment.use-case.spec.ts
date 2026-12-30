import { RejectPaymentUseCase } from './reject-payment.use-case';
import { InvoiceStatus } from '../../../../common/enums';
import type { BillingRepository } from '../../infrastructure/persistence/billing.repository';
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

const repo = {
  findInvoiceById: jest.fn(),
  rejectPayment: jest.fn(),
} as unknown as jest.Mocked<BillingRepository>;

describe('RejectPaymentUseCase', () => {
  const useCase = new RejectPaymentUseCase(repo, audit);

  beforeEach(() => jest.clearAllMocks());

  it('sends an invoice awaiting verification back to OPEN with the reason', async () => {
    repo.findInvoiceById.mockResolvedValue({ id: 'inv-1', status: InvoiceStatus.AWAITING_VERIFICATION } as never);
    repo.rejectPayment.mockResolvedValue({ id: 'inv-1', status: InvoiceStatus.OPEN } as never);

    await expect(useCase.execute('inv-1', 'Reference not found', actor)).resolves.toEqual({
      id: 'inv-1',
      status: InvoiceStatus.OPEN,
    });
    expect(repo.rejectPayment).toHaveBeenCalledWith('inv-1', 'Reference not found', expect.any(Function));
    await runAuditHook(repo.rejectPayment);
    expect(record).toHaveBeenCalledWith(actor, expect.objectContaining({
      action: 'INVOICE_REJECTED',
      targetType: 'INVOICE',
      targetId: 'inv-1',
      before: { status: InvoiceStatus.AWAITING_VERIFICATION },
    }), TX);
    // The free-text reason stays out of the audit entry.
    expect(JSON.stringify(record.mock.calls[0][1])).not.toContain('Reference not found');
  });

  it('refuses when a verify paid the invoice between the check and the update', async () => {
    repo.findInvoiceById.mockResolvedValue({ id: 'inv-1', status: InvoiceStatus.AWAITING_VERIFICATION } as never);
    repo.rejectPayment.mockResolvedValue(null as never);

    await expect(useCase.execute('inv-1', 'x', actor)).rejects.toMatchObject({ code: 'INVOICE_NOT_AWAITING', statusCode: 409 });
  });

  it('answers not found for an unknown invoice', async () => {
    repo.findInvoiceById.mockResolvedValue(null);

    await expect(useCase.execute('inv-x', 'x', actor)).rejects.toMatchObject({ code: 'INVOICE_NOT_FOUND', statusCode: 404 });
    expect(repo.rejectPayment).not.toHaveBeenCalled();
  });

  it.each([InvoiceStatus.OPEN, InvoiceStatus.PAID, InvoiceStatus.VOID])(
    'refuses an invoice that is %s, so a paid invoice is never reopened',
    async (status) => {
      repo.findInvoiceById.mockResolvedValue({ id: 'inv-1', status } as never);

      await expect(useCase.execute('inv-1', 'x', actor)).rejects.toMatchObject({
        code: 'INVOICE_NOT_AWAITING',
        statusCode: 409,
      });
      expect(repo.rejectPayment).not.toHaveBeenCalled();
    },
  );
});
