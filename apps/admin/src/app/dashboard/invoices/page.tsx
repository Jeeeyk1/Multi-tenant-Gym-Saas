import Link from 'next/link';
import { redirect } from 'next/navigation';
import { receiptOutline } from 'ionicons/icons';
import { EmptyState, PageHeader, Pagination } from '@gym-saas/ui';
import type { Metadata } from 'next';
import { load } from '@/lib/api';
import { formatDate, enumLabel, pageFromParam } from '@/lib/utils';
import { LoadError } from '@/components/states/load-error';

export const metadata: Metadata = { title: 'Invoices' };

interface Invoice {
  id: string;
  invoiceNumber: string;
  status: 'OPEN' | 'AWAITING_VERIFICATION' | 'PAID' | 'REJECTED' | 'VOID';
  amount: number;
  currency: string;
  dueAt: string | null;
  paidAt: string | null;
  createdAt: string;
  organization: { id: string; name: string };
}

const STATUS_STYLE: Record<Invoice['status'], string> = {
  OPEN: 'bg-primary/10 text-primary',
  AWAITING_VERIFICATION: 'bg-warning/10 text-warning',
  PAID: 'bg-success/10 text-success',
  REJECTED: 'bg-destructive/10 text-destructive',
  VOID: 'bg-foreground/5 text-muted-foreground',
};

function formatPhp(amount: number): string {
  return `₱${Number(amount).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  const page = pageFromParam(pageParam);
  const limit = 50;

  const { data: result, failure } = await load<[Invoice[], number]>(`/v1/admin/invoices?page=${page}&limit=${limit}`);
  const [invoices, total] = result ?? [[], 0];
  const pages = Math.max(1, Math.ceil(total / limit));
  const hrefFor = (p: number) => (p > 1 ? `/dashboard/invoices?page=${p}` : '/dashboard/invoices');
  // A stale link past the end opens the last page instead of an empty one.
  if (total > 0 && page > pages) redirect(hrefFor(pages));

  return (
    <div className="p-4 sm:p-8">
      <PageHeader eyebrow="FitOps" title="Invoices" description={result ? `${total.toLocaleString('en-US')} total` : undefined} className="mb-6" />

      {failure ? (
        <div className="rounded-xl border border-border bg-surface">
          <LoadError what="invoices" failure={failure} />
        </div>
      ) : invoices.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface">
          <EmptyState icon={receiptOutline} title="No invoices yet" message="Invoices appear here when gyms are billed." />
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-xl overflow-hidden">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground text-xs">
                  <th className="text-left px-4 py-3">Invoice</th>
                  <th className="text-left px-4 py-3">Organization</th>
                  <th className="text-left px-4 py-3">Amount</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-left px-4 py-3">Due</th>
                  <th className="text-left px-4 py-3">Paid</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-border last:border-0 hover:bg-foreground/5 transition">
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3 text-foreground">{inv.organization.name}</td>
                    <td className="px-4 py-3 text-foreground">{formatPhp(inv.amount)} <span className="text-muted-foreground text-xs">{inv.currency}</span></td>
                    <td className="px-4 py-3">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLE[inv.status]}`}>
                        {enumLabel(inv.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">{inv.dueAt ? formatDate(inv.dueAt) : '—'}</td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">{inv.paidAt ? formatDate(inv.paidAt) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {result && total > 0 ? (
        <Pagination
          className="mt-4"
          page={page}
          pages={pages}
          total={total}
          pageSize={limit}
          hrefFor={hrefFor}
          linkAs={Link}
          noun={{ one: 'invoice', other: 'invoices' }}
        />
      ) : null}
    </div>
  );
}
