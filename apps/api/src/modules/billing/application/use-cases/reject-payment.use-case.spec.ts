import { RejectPaymentUseCase } from './reject-payment.use-case';
import { InvoiceStatus } from '../../../../common/enums';
import type { BillingRepository } from '../../infrastructure/persistence/billing.repository';

const repo = {
  findInvoiceById: jest.fn(),
  rejectPayment: jest.fn(),
} as unknown as jest.Mocked<BillingRepository>;

describe('RejectPaymentUseCase', () => {
  const useCase = new RejectPaymentUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it('sends an invoice awaiting verification back to OPEN with the reason', async () => {
    repo.findInvoiceById.mockResolvedValue({ id: 'inv-1', status: InvoiceStatus.AWAITING_VERIFICATION } as never);
    repo.rejectPayment.mockResolvedValue({ id: 'inv-1', status: InvoiceStatus.OPEN } as never);

    await expect(useCase.execute('inv-1', 'Reference not found', 'admin-1')).resolves.toEqual({
      id: 'inv-1',
      status: InvoiceStatus.OPEN,
    });
    expect(repo.rejectPayment).toHaveBeenCalledWith('inv-1', 'Reference not found');
  });

  it('refuses when a verify paid the invoice between the check and the update', async () => {
    repo.findInvoiceById.mockResolvedValue({ id: 'inv-1', status: InvoiceStatus.AWAITING_VERIFICATION } as never);
    repo.rejectPayment.mockResolvedValue(null as never);

    await expect(useCase.execute('inv-1', 'x', 'admin-1')).rejects.toMatchObject({ code: 'INVOICE_NOT_AWAITING', statusCode: 409 });
  });

  it('answers not found for an unknown invoice', async () => {
    repo.findInvoiceById.mockResolvedValue(null);

    await expect(useCase.execute('inv-x', 'x', 'admin-1')).rejects.toMatchObject({ code: 'INVOICE_NOT_FOUND', statusCode: 404 });
    expect(repo.rejectPayment).not.toHaveBeenCalled();
  });

  it.each([InvoiceStatus.OPEN, InvoiceStatus.PAID, InvoiceStatus.VOID])(
    'refuses an invoice that is %s, so a paid invoice is never reopened',
    async (status) => {
      repo.findInvoiceById.mockResolvedValue({ id: 'inv-1', status } as never);

      await expect(useCase.execute('inv-1', 'x', 'admin-1')).rejects.toMatchObject({
        code: 'INVOICE_NOT_AWAITING',
        statusCode: 409,
      });
      expect(repo.rejectPayment).not.toHaveBeenCalled();
    },
  );
});
