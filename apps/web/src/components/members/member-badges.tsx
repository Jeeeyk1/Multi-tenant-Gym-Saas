import { cloudOfflineOutline, ribbonOutline } from 'ionicons/icons';
import { EmptyState } from '@gym-saas/ui';
import { cn } from '@/lib/utils';
import { BadgeMedal } from '@/components/badges/badge-medal';
import { CATEGORY_LABEL, RARITY_LABEL, TIER_LABEL } from '@/components/badges/badge-labels';
import type { BadgeCollection, CollectionBadge, GymCustomBadge } from '@/types/api';
import { AwardBadgeDialog } from './award-badge-dialog';
import { HubSection } from './hub-section';

function EarnedBadgeRow({ badge }: { badge: CollectionBadge }) {
  const earned = badge.earned!;
  return (
    <li className={cn('px-5 py-3 flex items-center gap-4', earned.expired && 'opacity-50')}>
      <BadgeMedal category={badge.category} tier={badge.tier} color={badge.color} icon={badge.icon} size={36} rarity={earned.expired ? null : badge.rarity} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground">
          {badge.name}
          {earned.isEquipped && !earned.expired && (
            <span className="ml-2 text-[10px] font-semibold text-primary">Equipped</span>
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          {[
            badge.tier && TIER_LABEL[badge.tier],
            badge.rarity && RARITY_LABEL[badge.rarity],
            badge.description,
            badge.timesEarned > 1 && `Earned ${badge.timesEarned} times`,
            earned.expired && 'Expired',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <p className="text-xs text-muted-foreground shrink-0">
        {new Date(earned.awardedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
      </p>
    </li>
  );
}

interface Props {
  gymId: string;
  memberId: string;
  /** `null` when it couldn't be loaded. */
  collection: BadgeCollection | null;
  /** Shows "Award badge" with these custom badges to choose from. */
  award: { customBadges: GymCustomBadge[] } | null;
}

/** The badges the member has earned, by category. */
export function MemberBadges({ gymId, memberId, collection, award }: Props) {
  const aside = award ? <AwardBadgeDialog gymId={gymId} memberId={memberId} customBadges={award.customBadges} /> : null;

  return (
    <HubSection id="badges" title="Badges" aside={aside}>
      {collection === null ? (
        <div className="rounded-xl border border-border bg-surface">
          <EmptyState icon={cloudOfflineOutline} tone="error" title="Couldn't load badges" message="Reload the page to try again." />
        </div>
      ) : collection.earnedCount === 0 ? (
        <div className="rounded-xl border border-border bg-surface">
          <EmptyState icon={ribbonOutline} title="No badges earned yet" />
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            {collection.earnedCount} of {collection.totalCount} badges earned
          </p>
          {collection.categories.map(({ category, badges }) => {
            const earned = badges.filter((b) => b.earned);
            if (earned.length === 0) return null;
            return (
              <div key={category} className="bg-surface border border-border rounded-xl overflow-hidden">
                <p className="px-5 pt-3 text-xs font-semibold text-muted-foreground">{CATEGORY_LABEL[category]}</p>
                <ul className="divide-y divide-border">
                  {earned.map((b) => <EarnedBadgeRow key={b.key} badge={b} />)}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </HubSection>
  );
}
