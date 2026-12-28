import { RejectPaymentUseCase } from './reject-payment.use-case';
import { InvoiceStatus } from '../../../../common/enums';
import type { BillingRepository } from '../../infrastructure/persistence/billing.repository';
import type { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';

const audit = {
  record: jest.fn().mockResolvedValue(undefined),
  recordAfter: jest.fn().mockResolvedValue(undefined),
  inTransaction: jest.fn((_actor: unknown, entry: unknown) => Object.assign(jest.fn().mockResolvedValue(undefined), { entry })),
} as unknown as jest.Mocked<AdminAuditService>;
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
    expect(repo.rejectPayment).toHaveBeenCalledWith('inv-1', 'Reference not found');
    expect(audit.recordAfter).toHaveBeenCalledWith(actor, expect.objectContaining({
      action: 'INVOICE_REJECTED',
      targetType: 'INVOICE',
      targetId: 'inv-1',
      before: { status: InvoiceStatus.AWAITING_VERIFICATION },
    }));
    // The free-text reason stays out of the audit entry.
    expect(JSON.stringify((audit.recordAfter as jest.Mock).mock.calls[0][1])).not.toContain('Reference not found');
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
