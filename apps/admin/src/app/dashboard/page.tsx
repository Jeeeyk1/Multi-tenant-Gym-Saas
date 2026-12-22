import type { Metadata } from 'next';
import { load } from '@/lib/api';
import { formatNumber } from '@/lib/utils';
import { LoadError } from '@/components/states/load-error';

export const metadata: Metadata = { title: 'Overview' };

interface Stats {
  totalGyms: number;
  totalMembers: number;
  checkInsToday: number;
  activeGyms: number;
  totalUsers: number;
  mrr: number;
  revenueThisMonth: number;
}

function formatPhp(amount: number): string {
  return `₱${Number(amount).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-surface border border-border rounded-xl p-5">
      <p className="text-xs font-medium text-muted-foreground mb-2">{label}</p>
      <p className="text-3xl font-bold text-foreground">{typeof value === 'number' ? formatNumber(value) : value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
    </div>
  );
}

export default async function DashboardPage() {
  const { data: stats, failure } = await load<Stats>('/v1/admin/stats');

  return (
    <div className="p-8">
      <p className="text-[13px] text-muted-foreground">FitOps</p>
      <h1 className="text-2xl font-bold text-foreground mb-1">Platform overview</h1>
      <p className="text-sm text-muted-foreground mb-8">Real-time snapshot across all gyms.</p>

      {failure ? (
        <div className="rounded-xl border border-border bg-surface">
          <LoadError what="the overview" failure={failure} />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          <StatCard label="MRR" value={formatPhp(stats.mrr)} />
          <StatCard label="Revenue this month" value={formatPhp(stats.revenueThisMonth)} />
          <StatCard label="Total gyms" value={stats.totalGyms} sub={`${stats.activeGyms} active`} />
          <StatCard label="Active gyms" value={stats.activeGyms} />
          <StatCard label="Total members" value={stats.totalMembers} />
          <StatCard label="Check-ins Today" value={stats.checkInsToday} />
          <StatCard label="Total users" value={stats.totalUsers} />
        </div>
      )}
    </div>
  );
}
