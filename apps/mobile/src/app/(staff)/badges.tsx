import React, { useState } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, TouchableOpacity, Modal, Platform, ScrollView } from 'react-native';
import { TextInput } from '../../components/TextInput';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { AppLoader } from '../../components/AppLoader';
import { useCustomBadges, useAwardBadge } from '../../hooks/badges';
import { BadgeMedal } from '../../components/badges/BadgeMedal';
import { useStaffMemberSearch } from '../../hooks/staff';
import { useDebouncedValue } from '../../lib/use-debounced-value';
import { formatApiError } from '../../lib/format-error';
import { STAFF_COLORS as COLORS, SPACING, RADIUS, FONT } from '../../constants/theme';
import type { CustomBadge, MemberListItem } from '../../types';
import { withStaffPermission } from '../../components/StaffPermissionGate';
import { Permission } from '../../constants/enums';
import { Icon } from '../../components/ui';

/** Matches listed in the award sheet; typing narrows them down. */
const AWARD_RESULTS_LIMIT = 8;
const SEARCH_DEBOUNCE_MS = 300;
const WEB_DASHBOARD_HINT = 'Badge types are created on the web dashboard.';
// Android's modal window resizes for the keyboard on its own.
const LIFT_FOR_KEYBOARD = Platform.OS === 'ios';

function AwardModal({
  badge,
  onClose,
}: {
  badge: CustomBadge | null;
  onClose: () => void;
}) {
  const awardMutation = useAwardBadge();
  const insets = useSafeAreaInsets();
  // KeyboardAvoidingView doesn't reliably lift a sheet inside a Modal (BUG-0001, BUG-0098), so reserve the keyboard height directly.
  const keyboard = useAnimatedKeyboard();
  const keyboardSpace = useAnimatedStyle(() => ({
    paddingBottom: LIFT_FOR_KEYBOARD ? keyboard.height.value : 0,
  }));

  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<MemberListItem | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // The API searches the whole gym, by name (and membership number for staff who see details).
  const debouncedSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
  const membersQ = useStaffMemberSearch(debouncedSearch, {
    limit: AWARD_RESULTS_LIMIT,
    enabled: badge !== null && selected === null,
  });
  const filtered: MemberListItem[] = membersQ.data?.data ?? [];

  const reset = () => {
    setSearch('');
    setSelected(null);
    setNotes('');
    setError(null);
    setDone(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleAward = () => {
    if (!badge || !selected) return;
    setError(null);
    awardMutation.mutate(
      { memberId: selected.id, customBadgeId: badge.id, proofNotes: notes.trim() || undefined },
      {
        onSuccess: () => setDone(true),
        onError: (err) => setError(formatApiError(err, 'Failed to award badge')),
      },
    );
  };

  return (
    <Modal visible={badge !== null} transparent animationType="slide" onRequestClose={handleClose}>
      <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={handleClose} />
      <Animated.View style={[styles.modalWrap, { paddingTop: insets.top }, keyboardSpace]} pointerEvents="box-none">
        <View style={styles.modalSheet}>
          <View style={styles.handle} />
          {done ? (
            <View style={styles.doneWrap}>
              <Icon name="checkmark-circle" size={48} color={COLORS.primary} />
              <Text style={styles.doneText}>
                Awarded {badge?.name} to {selected?.user.fullName}
              </Text>
              <TouchableOpacity style={[styles.awardBtn, { backgroundColor: COLORS.primary }]} onPress={handleClose}>
                <Text style={styles.awardBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={styles.modalTitle}>Award “{badge?.name}”</Text>
              <Text style={styles.modalLabel}>Member</Text>
              {selected ? (
                <TouchableOpacity
                  style={styles.selectedMember}
                  onPress={() => setSelected(null)}
                  accessibilityRole="button"
                  accessibilityLabel={selected.user.fullName}
                  accessibilityHint="Clears the selected member"
                >
                  <Text style={styles.selectedName}>{selected.user.fullName}</Text>
                  <Icon name="close-circle" size={20} color={COLORS.textMuted} />
                </TouchableOpacity>
              ) : (
                <>
                  <TextInput
                    style={styles.input}
                    placeholder="Search members…"
                    placeholderTextColor={COLORS.textMuted}
                    value={search}
                    onChangeText={setSearch}
                    autoFocus
                  />
                  {/* Shrinks and scrolls when the results and the keyboard don't both fit. */}
                  <ScrollView
                    style={styles.memberListScroll}
                    contentContainerStyle={styles.memberList}
                    keyboardShouldPersistTaps="handled"
                  >
                    {filtered.map((m) => (
                      <TouchableOpacity key={m.id} style={styles.memberRow} onPress={() => setSelected(m)}>
                        <Text style={styles.memberName}>{m.user.fullName}</Text>
                        <Text style={styles.memberNo}>{m.membershipNumber}</Text>
                      </TouchableOpacity>
                    ))}
                    {membersQ.isLoading ? (
                      <ActivityIndicator color={COLORS.primary} style={styles.membersLoader} />
                    ) : membersQ.isError ? (
                      <TouchableOpacity onPress={() => membersQ.refetch()} accessibilityRole="button">
                        <Text style={styles.noResults}>Couldn&apos;t load members. Tap to try again.</Text>
                      </TouchableOpacity>
                    ) : filtered.length === 0 ? (
                      <Text style={styles.noResults}>No members found</Text>
                    ) : null}
                  </ScrollView>
                </>
              )}

              {selected && (
                <>
                  <Text style={styles.modalLabel}>Note (optional)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Reason for the award…"
                    placeholderTextColor={COLORS.textMuted}
                    value={notes}
                    onChangeText={setNotes}
                  />
                </>
              )}

              {error && <Text style={styles.error}>{error}</Text>}

              <TouchableOpacity
                style={[
                  styles.awardBtn,
                  { backgroundColor: COLORS.primary },
                  (!selected || awardMutation.isPending) && styles.awardBtnDisabled,
                ]}
                onPress={handleAward}
                disabled={!selected || awardMutation.isPending}
              >
                {awardMutation.isPending ? (
                  <ActivityIndicator size="small" color={COLORS.onPrimary} />
                ) : (
                  <Text style={styles.awardBtnText}>Award badge</Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      </Animated.View>
    </Modal>
  );
}

function StaffBadgesScreen() {
  const router = useRouter();
  const badgesQ = useCustomBadges();
  const badges = badgesQ.data ?? [];
  const [awarding, setAwarding] = useState<CustomBadge | null>(null);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Icon name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.screenTitle}>Award badges</Text>
      </View>

      {badgesQ.isLoading ? (
        <View style={styles.centered}>
          <AppLoader />
        </View>
      ) : (
        <FlatList
          data={badges}
          keyExtractor={(item) => item.id}
          contentContainerStyle={badges.length === 0 ? styles.listEmpty : styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshControl={
            <RefreshControl refreshing={badgesQ.isRefetching} onRefresh={() => badgesQ.refetch()} tintColor={COLORS.primary} />
          }
          // With nothing listed the hint is the empty state's subtitle: the empty list has no padding to sit in.
          ListHeaderComponent={badges.length > 0 ? <Text style={styles.hint}>{WEB_DASHBOARD_HINT}</Text> : null}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.badgeCard}
              onPress={() => setAwarding(item)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={item.description ? `${item.name}, ${item.description}` : item.name}
              accessibilityHint="Awards this badge to a member"
            >
              <BadgeMedal category={item.category} tier={null} color={item.color} icon={item.icon} size={44} />
              <View style={styles.badgeInfo}>
                <Text style={styles.badgeName}>{item.name}</Text>
                {item.description ? (
                  <Text style={styles.badgeDesc} numberOfLines={2}>{item.description}</Text>
                ) : null}
              </View>
              <Icon name="chevron-forward" size={16} color={COLORS.border} />
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Icon name="ribbon-outline" size={48} color={COLORS.border} />
              <Text style={styles.emptyTitle}>No custom badges yet</Text>
              <Text style={styles.emptySub}>{WEB_DASHBOARD_HINT}</Text>
            </View>
          }
        />
      )}

      <AwardModal badge={awarding} onClose={() => setAwarding(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 52 : SPACING.lg,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  // 44pt tap target; pulled left so the arrow lines up with the content edge.
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10, marginRight: -6 },
  // Shrinks, so a long title wraps beside the back button instead of running off the screen.
  screenTitle: { flexShrink: 1, fontSize: 22, color: COLORS.text, ...FONT.bold },

  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: SPACING.lg },
  listEmpty: { flex: 1 },
  separator: { height: SPACING.md },
  hint: { fontSize: 12, color: COLORS.textMuted, ...FONT.regular, marginBottom: SPACING.md },

  badgeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  badgeInfo: { flex: 1, gap: 2 },
  badgeName: { fontSize: 15, color: COLORS.text, ...FONT.semibold },
  badgeDesc: { fontSize: 13, color: COLORS.textSecondary, ...FONT.regular },

  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  emptyTitle: { fontSize: 16, color: COLORS.textSecondary, ...FONT.semibold, marginTop: 8, textAlign: 'center' },
  emptySub: { fontSize: 13, color: COLORS.textMuted, ...FONT.regular, textAlign: 'center' },

  // Modal
  modalWrap: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(7, 26, 46, 0.6)' },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.lg,
    paddingBottom: Platform.OS === 'ios' ? 36 : SPACING.lg,
    gap: SPACING.sm,
    flexShrink: 1,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.border, marginBottom: SPACING.sm },
  modalTitle: { fontSize: 18, color: COLORS.text, ...FONT.bold, marginBottom: SPACING.xs },
  modalLabel: { fontSize: 12, color: COLORS.textMuted, ...FONT.semibold, marginTop: SPACING.sm },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 14,
    ...FONT.regular,
  },
  memberListScroll: { flexShrink: 1 },
  memberList: { gap: 2 },
  membersLoader: { paddingVertical: SPACING.md },
  // Wraps, so at the large text sizes the membership number goes under a long name.
  memberRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: SPACING.sm,
    paddingVertical: 12,
    paddingHorizontal: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  memberName: { flexShrink: 1, fontSize: 14, color: COLORS.text, ...FONT.medium },
  memberNo: { fontSize: 12, color: COLORS.textMuted, ...FONT.regular },
  noResults: { fontSize: 13, color: COLORS.textMuted, paddingVertical: SPACING.md, textAlign: 'center' },
  selectedMember: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
  },
  selectedName: { fontSize: 14, color: COLORS.text, ...FONT.medium },
  error: { fontSize: 13, color: COLORS.error, marginTop: SPACING.xs },
  awardBtn: {
    marginTop: SPACING.md,
    paddingVertical: 14,
    borderRadius: RADIUS.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  awardBtnDisabled: { opacity: 0.4 },
  awardBtnText: { fontSize: 15, color: COLORS.onPrimary, ...FONT.semibold },
  doneWrap: { alignItems: 'center', gap: SPACING.md, paddingVertical: SPACING.lg },
  doneText: { fontSize: 15, color: COLORS.text, ...FONT.medium, textAlign: 'center' },
});

export default withStaffPermission(Permission.BADGES_AWARD, 'Award badges', StaffBadgesScreen);
