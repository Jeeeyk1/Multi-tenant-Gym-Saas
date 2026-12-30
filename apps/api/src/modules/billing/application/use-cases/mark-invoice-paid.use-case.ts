import { Injectable, Logger } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { AdminAuditAction, AdminAuditTargetType, InvoiceStatus } from '../../../../common/enums';
import { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';
import { CacheService } from '../../../../common/cache/cache.service';
import { BillingRepository, PAYABLE_INVOICE_STATUSES } from '../../infrastructure/persistence/billing.repository';

/**
 * The single seam that confirms payment → activates the subscription. Called today by the
 * admin "verify payment" action; later by a payment-gateway webhook. Nothing downstream
 * depends on WHICH triggered it. Idempotent.
 *
 * `actor` is the system admin who confirmed the money (invoices.verified_by), taken from the admin's token,
 * never from a request body, and the payment is written to the admin audit trail in the same transaction.
 * A gateway webhook will call it without one.
 */
@Injectable()
export class MarkInvoicePaidUseCase {
  private readonly logger = new Logger(MarkInvoicePaidUseCase.name);

  constructor(
    private readonly repo: BillingRepository,
    private readonly cache: CacheService,
    private readonly audit: AdminAuditService,
  ) {}

  async execute(invoiceId: string, actor?: AdminActor) {
    const verifiedBy = actor?.adminId;
    const invoice = await this.repo.findInvoiceById(invoiceId);
    if (!invoice) throw new NotFoundError('Invoice not found', 'INVOICE_NOT_FOUND');
    if (invoice.status === InvoiceStatus.PAID) {
      return { id: invoice.id, status: InvoiceStatus.PAID };
    }
    if (!PAYABLE_INVOICE_STATUSES.includes(invoice.status as InvoiceStatus)) {
      throw new ConflictError('Invoice can no longer be paid', 'INVOICE_NOT_PAYABLE');
    }

    const audit = actor
      ? this.audit.inTransaction(actor, {
          action: AdminAuditAction.INVOICE_VERIFIED,
          targetType: AdminAuditTargetType.INVOICE,
          targetId: invoiceId,
          before: { status: invoice.status },
          after: { status: InvoiceStatus.PAID, organizationId: invoice.organizationId, subscriptionId: invoice.subscriptionId },
        })
      : undefined;
    const marked = await this.repo.markInvoicePaid(invoiceId, invoice.subscriptionId, verifiedBy, audit);
    if (!marked) {
      // Another request paid it a moment ago (still idempotent), or it is VOID/REJECTED and can't be paid.
      const current = await this.repo.findInvoiceById(invoiceId);
      if (current?.status === InvoiceStatus.PAID) return { id: invoiceId, status: InvoiceStatus.PAID };
      throw new ConflictError('Invoice can no longer be paid', 'INVOICE_NOT_PAYABLE');
    }
    const { invoice: paid, gymIds } = marked;

    this.logger.log(`invoice marked paid invoice=${invoiceId} org=${invoice.organizationId} by=${verifiedBy ?? 'system'}`);

    // Subscription status just changed → bust the cache the SubscriptionGuard reads.
    await Promise.all(gymIds.map((gymId) => this.cache.del(`sub:status:${gymId}`)));

    return paid;
  }
}
