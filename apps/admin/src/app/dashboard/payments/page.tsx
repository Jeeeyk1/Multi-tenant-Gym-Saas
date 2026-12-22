import type { Metadata } from 'next';
import { load } from '@/lib/api';
import { LoadError } from '@/components/states/load-error';
import { PaymentsClient } from './payments-client';

export const metadata: Metadata = { title: 'Payments' };

export interface PendingPayment {
  id: string;
  invoiceNumber: string;
  amount: number;
  currency: string;
  paymentReference: string | null;
  paymentMethod: string | null;
  paymentSubmittedAt: string | null;
  organization: { id: string; name: string };
}

export default async function PaymentsPage() {
  const { data: payments, failure } = await load<PendingPayment[]>('/v1/admin/payments/pending');

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-[13px] text-muted-foreground">FitOps</p>
        <h1 className="text-2xl font-bold text-foreground mb-1">Pending payments</h1>
        {payments ? <p className="text-sm text-muted-foreground">{payments.length} awaiting verification</p> : null}
      </div>

      {failure ? (
        <div className="rounded-xl border border-border bg-surface">
          <LoadError what="payments" failure={failure} />
        </div>
      ) : (
        <PaymentsClient initialPayments={payments} />
      )}
    </div>
  );
}
