import { Injectable, Logger } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { InvoiceStatus } from '../../../../common/enums';
import { BillingRepository } from '../../infrastructure/persistence/billing.repository';

/** Admin rejects a submitted payment reference → invoice back to OPEN so the owner resubmits. */
@Injectable()
export class RejectPaymentUseCase {
  private readonly logger = new Logger(RejectPaymentUseCase.name);

  constructor(private readonly repo: BillingRepository) {}

  /** `rejectedBy` is the signed-in system admin; the invoice has no column for it, so it is logged. */
  async execute(invoiceId: string, reason: string, rejectedBy: string) {
    const invoice = await this.repo.findInvoiceById(invoiceId);
    if (!invoice) throw new NotFoundError('Invoice not found', 'INVOICE_NOT_FOUND');
    if (invoice.status !== InvoiceStatus.AWAITING_VERIFICATION) {
      throw new ConflictError('Invoice is not awaiting verification', 'INVOICE_NOT_AWAITING');
    }
    const rejected = await this.repo.rejectPayment(invoiceId, reason);
    // Verified (or rejected) by someone else between the check and the update.
    if (!rejected) throw new ConflictError('Invoice is not awaiting verification', 'INVOICE_NOT_AWAITING');
    this.logger.log(`payment rejected invoice=${invoiceId} org=${invoice.organizationId} by=${rejectedBy}`);
    return rejected;
  }
}
