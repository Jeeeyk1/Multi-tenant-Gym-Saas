import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { addOutline, cloudOfflineOutline, peopleOutline } from 'ionicons/icons';
import { MemberStatus } from '@gym-saas/contracts';
import { EmptyState, PageContainer, Icon, PageHeader, Pagination, buttonClasses } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { api } from '@/lib/api';
import { MembersTable } from '@/components/members/members-table';
import { todayInZone } from '@/components/members/calendar-date';
import { BulkInviteButton } from '@/components/members/bulk-invite-button';
import { ListToolbar } from '@/components/tables/list-toolbar';
import { pageFromParam, redirectPastLastPage } from '@/lib/pagination';
import type { GymDetail, MembersPage } from '@/types/api';
import { SEARCH_MAX_LENGTH } from '@/lib/utils';

export const metadata: Metadata = { title: 'Members' };

const PAGE_SIZE = 25;

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: MemberStatus.ACTIVE, label: 'Active' },
  { value: MemberStatus.EXPIRED, label: 'Expired' },
  { value: MemberStatus.SUSPENDED, label: 'Suspended' },
];
const STATUS_VALUES = STATUS_FILTERS.map((s) => s.value).filter(Boolean);

interface Props {
  searchParams: Promise<{ page?: string; search?: string; status?: string }>;
}

export default async function MembersPage({ searchParams }: Props) {
  const [user, params] = await Promise.all([getSessionUser(), searchParams]);
  if (!user) return null;
  if (!user.permissions.includes('members.view')) redirect('/dashboard');

  const page = pageFromParam(params.page);
  // A longer search (e.g. a pasted URL) is cut to what the API accepts instead of failing the page.
  const search = params.search?.trim().slice(0, SEARCH_MAX_LENGTH) ?? '';
  const status = STATUS_VALUES.includes(params.status ?? '') ? params.status! : '';

  const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (search) query.set('search', search);
  if (status) query.set('status', status);
  const [result, gym] = await Promise.all([
    api.get<MembersPage>(`/gyms/${user.gymId}/members?${query}`).catch(() => null),
    api.get<GymDetail>(`/gyms/${user.gymId}/detail`).catch(() => null),
  ]);
  const gymToday = gym ? todayInZone(gym.timezone) : null;

  const filtered = Boolean(search || status);
  const hrefFor = (p: number) => {
    const q = new URLSearchParams();
    if (search) q.set('search', search);
    if (status) q.set('status', status);
    if (p > 1) q.set('page', String(p));
    const qs = q.toString();
    return qs ? `/dashboard/members?${qs}` : '/dashboard/members';
  };
  redirectPastLastPage(page, result?.meta, hrefFor);

  return (
    <PageContainer>
      <PageHeader
        title="Members"
        description={
          result
            ? `${result.meta.total.toLocaleString('en-US')} ${filtered ? 'matching' : result.meta.total === 1 ? 'member' : 'members'}`
            : undefined
        }
        actions={
          <>
            <BulkInviteButton />
            <Link href="/dashboard/members/new" className={buttonClasses('primary', 'md')}>
              <Icon icon={addOutline} size={18} />
              Register member
            </Link>
          </>
        }
      />

      <ListToolbar searchLabel="Search by name, email or membership number" statuses={STATUS_FILTERS} />

      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {!result ? (
          <EmptyState icon={cloudOfflineOutline} tone="error" title="Couldn't load members" message="Check your connection, then reload the page." />
        ) : result.data.length === 0 ? (
          <EmptyState
            icon={peopleOutline}
            title={filtered ? 'No members match' : 'No members yet'}
            message={filtered ? 'Try another search or status.' : 'Register your first member, or invite several at once.'}
          />
        ) : (
          <MembersTable members={result.data} gymToday={gymToday} />
        )}
      </div>

      {result && result.meta.total > 0 ? (
        <Pagination
          page={page}
          pages={result.meta.totalPages}
          total={result.meta.total}
          pageSize={PAGE_SIZE}
          hrefFor={hrefFor}
          linkAs={Link}
          noun={{ one: 'member', other: 'members' }}
        />
      ) : null}
    </PageContainer>
  );
}
