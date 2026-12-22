import type { Metadata } from 'next';
import { load } from '@/lib/api';
import { LoadError } from '@/components/states/load-error';
import { LeadsClient } from './leads-client';

export const metadata: Metadata = { title: 'Leads' };

export interface SignupRequest {
  id: string;
  gymName: string;
  ownerName: string;
  email: string;
  phone: string | null;
  planInterest: string | null;
  status: 'NEW' | 'CONTACTED' | 'CONVERTED' | 'REJECTED';
  notes: string | null;
  createdAt: string;
}

export default async function LeadsPage() {
  const { data: leads, failure } = await load<SignupRequest[]>('/v1/admin/signup-requests');

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-[13px] text-muted-foreground">FitOps</p>
        <h1 className="text-2xl font-bold text-foreground mb-1">Signup requests</h1>
        {leads ? (
          <p className="text-sm text-muted-foreground">
            {leads.filter((l) => l.status === 'NEW').length} new · {leads.length} total
          </p>
        ) : null}
      </div>

      {failure ? (
        <div className="rounded-xl border border-border bg-surface">
          <LoadError what="signup requests" failure={failure} />
        </div>
      ) : (
        <LeadsClient initialLeads={leads} />
      )}
    </div>
  );
}
