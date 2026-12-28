import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Text } from '../../components/Text';
import { useTheme } from '../../context/ThemeContext';
import { useBadgeCollection } from '../../hooks/badges';
import { BadgeMedal, rareMedalRoom } from '../../components/badges/BadgeMedal';
import { BadgeDetailSheet } from '../../components/badges/BadgeDetailSheet';
import { CATEGORY_HINT, CATEGORY_LABEL, progressLabel } from '../../components/badges/badge-labels';
import { Notice, TextButton } from '../../components/onboarding/controls';
import { formatApiError } from '../../lib/format-error';
import { useIsLargeText } from '../../hooks/large-text';
import type { CollectionBadge } from '../../types';
import { Icon, ScreenHeader } from '../../components/ui';
import { MembershipReadOnlyNote } from '../../components/membership/MembershipReadOnlyNote';

const SLOT_MEDAL_SIZE = 46;

/** At the accessibility sizes a cell is a full-width row (medal, then the name), so names wrap at word boundaries. */
function BadgeCell({ badge, onPress, largeText }: { badge: CollectionBadge; onPress: () => void; largeText: boolean }) {
  const { theme } = useTheme();
  const C = theme.colors;
  const earned = badge.earned;
  const pct = badge.progress ? Math.min(1, badge.progress.current / Math.max(1, badge.progress.target)) : 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${badge.name}, ${earned ? (earned.isEquipped ? 'equipped' : 'earned') : 'locked'}${
        !earned && badge.progress ? `, ${progressLabel(badge.progress)}` : ''
      }`}
      style={({ pressed }) => [styles.cell, largeText && styles.cellRow, pressed && { opacity: 0.8 }]}
    >
      <BadgeMedal category={badge.category} tier={badge.tier} color={badge.color} icon={badge.icon} size={58} locked={!earned} rarity={earned?.expired ? null : badge.rarity} alignWithRare>
        {earned?.isEquipped && (
          <View style={[styles.equippedDot, { backgroundColor: theme.primary, borderColor: C.background }]}>
            <Icon name="checkmark" size={16} color={theme.onPrimary} />
          </View>
        )}
      </BadgeMedal>
      <View style={largeText ? styles.rowText : styles.cellText}>
        <Text
          variant="caption"
          style={{ color: earned ? C.text : C.textSecondary, textAlign: largeText ? 'left' : 'center' }}
          numberOfLines={2} expandAtLargeText
        >
          {badge.name}
        </Text>
        {!earned && badge.progress && (
          <View style={[styles.bar, { backgroundColor: C.border }]}>
            <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: theme.primary }} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

export default function BadgesScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const C = theme.colors;
  const largeText = useIsLargeText();
  const collectionQ = useBadgeCollection();
  const [selected, setSelected] = useState<CollectionBadge | null>(null);
  const data = collectionQ.data;

  // Keep the open card in sync after equipping (the collection refetches).
  const selectedNow = selected && data
    ? data.categories.flatMap((c) => c.badges).find((b) => b.key === selected.key) ?? selected
    : selected;

  return (
    <View style={[styles.root, { backgroundColor: C.background }]}>
      <ScreenHeader
        title="Badges"
        onBack={() => router.back()}
        right={
          data ? (
            <Text variant="label" style={{ color: C.textSecondary }}>
              {data.earnedCount} of {data.totalCount}
            </Text>
          ) : undefined
        }
      />

      {collectionQ.isLoading ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={theme.accentText} />
      ) : collectionQ.isError || !data ? (
        <View style={styles.content}>
          <Notice tone="error">{formatApiError(collectionQ.error, 'Could not load your badges.')}</Notice>
          <TextButton label="Try again" onPress={() => collectionQ.refetch()} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={collectionQ.isRefetching} onRefresh={() => collectionQ.refetch()} tintColor={theme.accentText} />}
        >
          <MembershipReadOnlyNote what="Equipping badges is" testID="membership-read-only-note-badges" />
          <Text variant="label" style={{ color: C.textSecondary }}>
            EQUIPPED · ONE PER CATEGORY
          </Text>
          <View style={[styles.slots, largeText && styles.slotsStacked]}>
            {data.categories.map(({ category, equipped }) => {
              const label = (
                <Text variant="caption" style={{ color: C.textMuted }}>
                  {CATEGORY_LABEL[category]}
                </Text>
              );
              const medal = equipped ? (
                <BadgeMedal category={category} tier={equipped.tier} color={equipped.color} icon={equipped.icon} size={SLOT_MEDAL_SIZE} rarity={equipped.rarity} alignWithRare />
              ) : (
                <View style={[styles.emptyMedal, rareMedalRoom(SLOT_MEDAL_SIZE), { borderColor: C.border }]}>
                  <Icon name="add" size={20} color={C.textMuted} />
                </View>
              );
              const name = (
                <Text
                  variant="caption"
                  style={{ color: equipped ? C.text : C.textMuted, textAlign: largeText ? 'left' : 'center' }}
                  numberOfLines={equipped ? 2 : undefined} expandAtLargeText
                >
                  {equipped ? equipped.name : 'Tap a badge below'}
                </Text>
              );
              return (
                <Pressable
                  key={category}
                  onPress={() => equipped && setSelected(equipped)}
                  disabled={!equipped}
                  accessibilityRole={equipped ? 'button' : undefined}
                  accessibilityLabel={`${CATEGORY_LABEL[category]}: ${equipped ? equipped.name : 'empty'}`}
                  style={[
                    styles.slot,
                    largeText && styles.slotRow,
                    { borderColor: C.border, backgroundColor: C.surface },
                    !equipped && { borderStyle: 'dashed' },
                  ]}
                >
                  {largeText ? (
                    <>
                      {medal}
                      <View style={styles.rowText}>
                        {label}
                        {name}
                      </View>
                    </>
                  ) : (
                    <>
                      {label}
                      {medal}
                      {name}
                    </>
                  )}
                </Pressable>
              );
            })}
          </View>

          {data.categories.map(({ category, badges }) =>
            badges.length === 0 ? null : (
              <View key={category} style={styles.section}>
                <View style={{ gap: 2 }}>
                  <Text variant="h3" style={{ color: C.text }}>
                    {CATEGORY_LABEL[category]}
                  </Text>
                  <Text variant="caption" style={{ color: C.textSecondary }}>
                    {CATEGORY_HINT[category]} · {badges.filter((b) => b.earned).length} of {badges.length}
                  </Text>
                </View>
                <View style={styles.grid}>
                  {badges.map((b) => (
                    <BadgeCell key={b.key} badge={b} onPress={() => setSelected(b)} largeText={largeText} />
                  ))}
                </View>
              </View>
            ),
          )}
        </ScrollView>
      )}

      <BadgeDetailSheet badge={selectedNow} onClose={() => setSelected(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  slots: { flexDirection: 'row', gap: 8 },
  slotsStacked: { flexDirection: 'column' },
  slotRow: { flex: 0, flexDirection: 'row', paddingHorizontal: 12, gap: 12 },
  slot: { flex: 1, borderWidth: 1.5, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 6, alignItems: 'center', gap: 6 },
  emptyMedal: { width: SLOT_MEDAL_SIZE, height: SLOT_MEDAL_SIZE, borderRadius: SLOT_MEDAL_SIZE / 2, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  section: { gap: 12, marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 },
  cell: { width: '33.33%', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  cellRow: { width: '100%', flexDirection: 'row', gap: 12 },
  cellText: { alignSelf: 'stretch', alignItems: 'center', gap: 6 },
  rowText: { flex: 1, gap: 6 },
  equippedDot: { position: 'absolute', right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  bar: { width: '70%', height: 4, borderRadius: 2, overflow: 'hidden' },
});
