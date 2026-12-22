import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { MemberStatus } from '@gym-saas/contracts';
import { PageContainer, PageHeader, StatusPill } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { isUuid } from '@/lib/session-gym';
import { api } from '@/lib/api';
import { enumLabel } from '@/lib/utils';
import { MEMBER_STATUS_TONE } from '@/lib/member-status';
import { MemberActions } from '@/components/members/member-actions';
import { MemberBadges } from '@/components/members/member-badges';
import { RecentVisits } from '@/components/members/recent-visits';
import { RenewalHistory } from '@/components/members/renewal-history';
import { formatCalendarDate } from '@/components/members/calendar-date';
import { BadgeStack } from '@/components/badges/badge-stack';
import type {
  BadgeCollection,
  CheckInsPage,
  EquippedBadge,
  GymCustomBadge,
  MemberDetail,
  MembershipPlan,
  RenewalRecord,
} from '@/types/api';

export const metadata: Metadata = { title: 'Member' };

const RECENT_VISITS = 10;
const RECENT_RENEWALS = 20;

function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 border-b border-border last:border-0">
      <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-foreground text-right">{value}</dd>
    </div>
  );
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

interface Props {
  params: Promise<{ id: string }>;
}

export default async function MemberDetailPage({ params }: Props) {
  const [user, { id: memberId }] = await Promise.all([getSessionUser(), params]);
  if (!user) return null;
  if (!user.permissions.includes('members.view')) redirect('/dashboard');
  // The id goes into API paths below, so anything but a UUID is simply not a member.
  if (!isUuid(memberId)) notFound();

  // The same permissions the API checks for each read and action.
  const can = (permission: string) => user.permissions.includes(permission);
  const canSeeVisits = can('checkins.view');
  const canSeeRenewals = can('members.details');
  const canAward = can('badges.award');
  const allowedActions = {
    checkIn: can('checkins.manage'),
    renew: can('members.renew'),
    suspend: can('members.suspend'),
    reactivate: can('members.edit'),
    remove: can('members.delete'),
  };

  const gym = `/gyms/${user.gymId}`;
  const [member, visits, renewals, plans, collection, customBadges] = await Promise.all([
    api.get<MemberDetail>(`${gym}/members/${memberId}`).catch(() => null),
    canSeeVisits
      ? api.get<CheckInsPage>(`${gym}/checkins?memberId=${memberId}&limit=${RECENT_VISITS}`).catch(() => null)
      : Promise.resolve(null),
    canSeeRenewals
      ? api.get<RenewalRecord[]>(`${gym}/members/${memberId}/renewals?limit=${RECENT_RENEWALS}`).catch(() => null)
      : Promise.resolve(null),
    allowedActions.renew ? api.get<MembershipPlan[]>(`${gym}/plans`).catch(() => [] as MembershipPlan[]) : Promise.resolve([]),
    api.get<BadgeCollection>(`${gym}/members/${memberId}/badges/collection`).catch(() => null),
    canAward ? api.get<GymCustomBadge[]>(`${gym}/badges/custom`).catch(() => [] as GymCustomBadge[]) : Promise.resolve([]),
  ]);

  if (!member) notFound();

  const equipped: EquippedBadge[] = (collection?.categories ?? []).flatMap(({ equipped: b }) =>
    b?.earned
      ? [{
          memberBadgeId: b.earned.memberBadgeId,
          key: b.key,
          awardedAt: b.earned.awardedAt,
          category: b.category,
          name: b.name,
          description: b.description,
          icon: b.icon,
          color: b.color,
          tier: b.tier,
          rarity: b.rarity,
        }]
      : [],
  );
  // History is newest first, so an open visit is always the first one.
  const openVisit = visits?.data[0] && !visits.data[0].checkedOutAt ? visits.data[0] : null;

  return (
    <PageContainer>
      <PageHeader
        title={member.user.fullName}
        description={<span className="font-mono">{member.membershipNumber}</span>}
        back={{ href: '/dashboard/members', label: 'Members' }}
        linkAs={Link}
        leading={
          <div className="w-16 h-16 rounded-full bg-surface border border-border flex items-center justify-center shrink-0">
            <span className="text-xl font-bold text-primary">{getInitials(member.user.fullName)}</span>
          </div>
        }
        titleAddon={
          <>
            <BadgeStack badges={equipped} size={24} />
            <StatusPill tone={MEMBER_STATUS_TONE[member.status] ?? 'neutral'}>{enumLabel(member.status)}</StatusPill>
            {openVisit && <StatusPill tone="info">In the gym since {formatTime(openVisit.checkedInAt)}</StatusPill>}
          </>
        }
        actions={<MemberActions member={member} plans={plans} checkedIn={!!openVisit} allowed={allowedActions} />}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <div className="space-y-6">
          {member.status === MemberStatus.DELETED && (
            <p className="rounded-xl border border-border bg-surface px-5 py-4 text-sm text-muted-foreground">
              This member deleted their account. Their payment and attendance history is kept.
            </p>
          )}
          <dl className="bg-surface border border-border rounded-xl px-5 py-1">
            <InfoRow label="Plan" value={member.membershipPlan?.name ?? '—'} />
            <InfoRow label="Expiry" value={member.expiryDate ? formatCalendarDate(member.expiryDate, 'long') : '—'} />
            <InfoRow
              label="Joined"
              value={new Date(member.joinedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
            />
            <InfoRow label="Email" value={member.user.email} />
            <InfoRow label="Phone" value={member.user.phone ?? '—'} />
          </dl>
        </div>

        <div className="space-y-6">
          {canSeeVisits && <RecentVisits visits={visits} />}
          {canSeeRenewals && <RenewalHistory renewals={renewals} />}
          <MemberBadges
            gymId={user.gymId}
            memberId={memberId}
            collection={collection}
            award={canAward ? { customBadges } : null}
          />
        </div>
      </div>
    </PageContainer>
  );
}
