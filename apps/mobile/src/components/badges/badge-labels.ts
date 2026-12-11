import { BadgeCategory, BadgeCriteriaType, BadgeRarity, BadgeTier } from '../../constants/enums';
import { BADGE_COLORS } from '../../constants/theme';
import type { BadgeCollection, CollectionBadge, MemberBadge } from '../../types';

export const CATEGORY_LABEL: Record<BadgeCategory, string> = {
  [BadgeCategory.CONSISTENCY]: 'Consistency',
  [BadgeCategory.LOYALTY]: 'Loyalty',
  [BadgeCategory.STRENGTH]: 'Strength',
};

export const CATEGORY_HINT: Record<BadgeCategory, string> = {
  [BadgeCategory.CONSISTENCY]: 'Showing up: streaks, sessions, habits',
  [BadgeCategory.LOYALTY]: 'Sticking with your gym',
  [BadgeCategory.STRENGTH]: 'What you lift',
};

export const CATEGORY_ORDER: BadgeCategory[] = [BadgeCategory.CONSISTENCY, BadgeCategory.LOYALTY, BadgeCategory.STRENGTH];

export const TIER_LABEL: Record<BadgeTier, string> = {
  [BadgeTier.GOLD]: 'Gold',
  [BadgeTier.SILVER]: 'Silver',
  [BadgeTier.BRONZE]: 'Bronze',
};

export const RARITY_LABEL: Record<BadgeRarity, string> = {
  [BadgeRarity.LEGENDARY]: 'Legendary',
  [BadgeRarity.EPIC]: 'Epic',
};

/** The badge definition a member's badge came from, as the API keys it (`catalog:<id>` …). */
export function memberBadgeKey(b: MemberBadge): string {
  if (b.badgeCatalog) return `catalog:${b.badgeCatalog.id}`;
  if (b.milestoneBadge) return `milestone:${b.milestoneBadge.id}`;
  return `custom:${b.customBadge?.id}`;
}

/** The definition fields of a member's badge, whichever kind it is. */
export function memberBadgeView(b: MemberBadge) {
  return {
    category: b.category,
    name: b.badgeCatalog?.name ?? b.customBadge?.name ?? b.milestoneBadge?.badgeName ?? 'Badge',
    description: b.badgeCatalog?.description ?? b.customBadge?.description ?? b.milestoneBadge?.description ?? null,
    icon: b.badgeCatalog?.icon ?? b.customBadge?.icon ?? b.milestoneBadge?.icon ?? 'ribbon',
    color: b.badgeCatalog?.color ?? b.customBadge?.color ?? b.milestoneBadge?.color ?? BADGE_COLORS.FALLBACK,
    tier: b.badgeRank ?? b.milestoneBadge?.tier ?? b.badgeCatalog?.tier ?? null,
    rarity: b.rarity,
  };
}

// Keyed by string: criteriaType can be a rule the app doesn't list, which simply has no line.
const RULE_HINT = new Map<string, string>([
  // Matches the API (badges/domain/streaks.ts): at least 75% of the month's weeks with 5+ on-target days.
  [BadgeCriteriaType.NUTRITION_MONTHS, 'A month counts when at least 3 of every 4 of its weeks have 5 or more on-target days.'],
  [
    BadgeCriteriaType.OVERLOAD_WEEKS,
    'A week counts when every muscle group you trained beat last time. Deload weeks pause your streak.',
  ],
]);

/** A line on how a badge is earned, for rules the name and description don't make obvious. */
export function badgeRuleHint(badge: Pick<CollectionBadge, 'criteriaType'>): string | null {
  return (badge.criteriaType && RULE_HINT.get(badge.criteriaType)) || null;
}

/** "2 of 3 consistent months" */
export function progressLabel(progress: { current: number; target: number; unit: string }): string {
  return `${progress.current} of ${progress.target} ${progress.unit}`;
}

/**
 * The member's overload streak in weeks, read from the overload badges' progress (the API counts it, capped at each
 * badge's target, so the highest is the streak up to the top tier). Null when the gym offers no overload badge.
 */
export function overloadStreakWeeks(collection: BadgeCollection): number | null {
  const counts = collection.categories
    .flatMap((c) => c.badges)
    .filter((b) => b.criteriaType === BadgeCriteriaType.OVERLOAD_WEEKS && b.progress)
    .map((b) => b.progress?.current ?? 0);
  return counts.length > 0 ? Math.max(...counts) : null;
}
