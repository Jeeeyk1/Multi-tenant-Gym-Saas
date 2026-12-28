import { Injectable, Logger } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { AdminAuditAction, AdminAuditTargetType, InvoiceStatus } from '../../../../common/enums';
import { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';
import { BillingRepository } from '../../infrastructure/persistence/billing.repository';

/** Admin rejects a submitted payment reference → invoice back to OPEN so the owner resubmits. */
@Injectable()
export class RejectPaymentUseCase {
  private readonly logger = new Logger(RejectPaymentUseCase.name);

  constructor(
    private readonly repo: BillingRepository,
    private readonly audit: AdminAuditService,
  ) {}

  /** `actor` is the signed-in system admin; the invoice has no column for it, so the audit trail records it. */
  async execute(invoiceId: string, reason: string, actor: AdminActor) {
    const invoice = await this.repo.findInvoiceById(invoiceId);
    if (!invoice) throw new NotFoundError('Invoice not found', 'INVOICE_NOT_FOUND');
    if (invoice.status !== InvoiceStatus.AWAITING_VERIFICATION) {
      throw new ConflictError('Invoice is not awaiting verification', 'INVOICE_NOT_AWAITING');
    }
    // The reason is free text shown to the owner, so the audit entry records only the status change.
    const rejected = await this.repo.rejectPayment(
      invoiceId,
      reason,
      this.audit.inTransaction(actor, {
        action: AdminAuditAction.INVOICE_REJECTED,
        targetType: AdminAuditTargetType.INVOICE,
        targetId: invoiceId,
        before: { status: InvoiceStatus.AWAITING_VERIFICATION },
        after: { status: InvoiceStatus.OPEN, organizationId: invoice.organizationId },
      }),
    );
    // Verified (or rejected) by someone else between the check and the update.
    if (!rejected) throw new ConflictError('Invoice is not awaiting verification', 'INVOICE_NOT_AWAITING');
    this.logger.log(`payment rejected invoice=${invoiceId} org=${invoice.organizationId} by=${actor.adminId}`);
    return rejected;
  }
}
