import React, { useEffect, useMemo, useState } from 'react';
import { View, FlatList, StyleSheet, RefreshControl, TouchableOpacity, ScrollView, ActivityIndicator, Pressable, Keyboard } from 'react-native';
import { TextInput } from '../../../components/TextInput';
import { Text } from '../../../components/Text';
import { AVATAR_INITIALS_MAX_FONT_SCALE } from '../../../theme/typography';
import { useIsLargeText } from '../../../hooks/large-text';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { AppLoader } from '../../../components/AppLoader';
import { StaffHeader } from '../../../components/StaffHeader';
import {
  EXPIRING_SOON_DAYS,
  useStaffMemberCount,
  useStaffMemberList,
  type StaffMemberFilters,
} from '../../../hooks/staff';
import { STAFF_COLORS as COLORS, SPACING, RADIUS, FONT } from '../../../constants/theme';
import type { MemberListItem } from '../../../types';
import { useAuth } from '../../../context/AuthContext';
import { MemberStatus, Permission } from '../../../constants/enums';
import { enumLabel } from '../../../lib/enum-label';
import { useDebouncedValue } from '../../../lib/use-debounced-value';
import { Icon } from '../../../components/ui';

const STATUS_COLOR: Record<string, string> = {
  ACTIVE: COLORS.active,
  EXPIRED: COLORS.expired,
  SUSPENDED: COLORS.suspended,
};

type MemberFilter = 'all' | 'active' | 'expiring' | 'expired';

const FILTERS: { key: MemberFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'expiring', label: 'Expiring' },
  { key: 'expired', label: 'Expired' },
];

/** What each chip asks the API for. */
const FILTER_QUERY: Record<MemberFilter, StaffMemberFilters> = {
  all: {},
  active: { status: MemberStatus.ACTIVE },
  expiring: { expiringWithinDays: EXPIRING_SOON_DAYS },
  expired: { status: MemberStatus.EXPIRED },
};

const SEARCH_DEBOUNCE_MS = 300;

function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

function formatExpiry(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Without members.details (trainers) the API sends only name and status, so details are hidden. */
function MemberRow({ item, showDetails, onPress }: { item: MemberListItem; showDetails: boolean; onPress: () => void }) {
  const statusColor = STATUS_COLOR[item.status] ?? COLORS.textMuted;
  const details = showDetails
    ? [`${item.membershipNumber}${item.membershipPlan ? ` · ${item.membershipPlan.name}` : ''}`, enumLabel(item.status), `Exp ${formatExpiry(item.expiryDate)}`]
    : [enumLabel(item.status)];
  // At the accessibility sizes the pill and expiry go under the name, which otherwise gets no width at all.
  const largeText = useIsLargeText();
  const statusAndExpiry = (
    <View style={largeText ? styles.rowStatusStacked : styles.rowRight}>
      <View style={[styles.statusBadge, { backgroundColor: statusColor + '1F' }]}>
        <Text style={[styles.statusText, { color: statusColor }]}>{enumLabel(item.status)}</Text>
      </View>
      {showDetails && <Text style={styles.expiryText}>Exp {formatExpiry(item.expiryDate)}</Text>}
    </View>
  );
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={[item.user.fullName, ...details].join(', ')}
    >
      <View style={[styles.avatar, { backgroundColor: COLORS.primary + '18' }]}>
        <Text maxFontSizeMultiplier={AVATAR_INITIALS_MAX_FONT_SCALE} style={[styles.avatarText, { color: COLORS.primary }]}>{getInitials(item.user.fullName)}</Text>
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.memberName} numberOfLines={1} expandAtLargeText>
          {item.user.fullName}
        </Text>
        {showDetails && (
          <Text style={styles.memberSub} numberOfLines={1} expandAtLargeText>
            {item.membershipNumber}
            {item.membershipPlan ? ` · ${item.membershipPlan.name}` : ''}
          </Text>
        )}
        {largeText && statusAndExpiry}
      </View>
      {!largeText && statusAndExpiry}
      <Icon name="chevron-forward" size={16} color={COLORS.border} />
    </TouchableOpacity>
  );
}

export default function MembersScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ filter?: string }>();
  const { can } = useAuth();
  const showDetails = can(Permission.MEMBERS_DETAILS);
  // "Expiring" needs expiry dates, which only staff with members.details receive.
  const filters = useMemo(() => (showDetails ? FILTERS : FILTERS.filter((f) => f.key !== 'expiring')), [showDetails]);
  const [search, setSearch] = useState('');
  const initialFilter = (filters.some((f) => f.key === params.filter) ? params.filter : 'all') as MemberFilter;
  const [filter, setFilter] = useState<MemberFilter>(initialFilter);

  // Tabs stay mounted, so a fresh `filter` param from the dashboard tiles must be
  // applied on navigation — not only on first mount.
  useEffect(() => {
    if (filters.some((f) => f.key === params.filter)) {
      setFilter(params.filter as MemberFilter);
    }
  }, [params.filter, filters]);

  // Search and filters run on the server, so they cover the whole gym and not just the loaded pages.
  const debouncedSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
  const membersQ = useStaffMemberList({ ...FILTER_QUERY[filter], search: debouncedSearch || undefined });
  const allCountQ = useStaffMemberCount(FILTER_QUERY.all);
  const activeCountQ = useStaffMemberCount(FILTER_QUERY.active);
  const expiringCountQ = useStaffMemberCount(FILTER_QUERY.expiring, showDetails);
  const expiredCountQ = useStaffMemberCount(FILTER_QUERY.expired);

  const members: MemberListItem[] = useMemo(
    () => membersQ.data?.pages.flatMap((p) => p.data) ?? [],
    [membersQ.data],
  );
  const isLoading = membersQ.isLoading;
  // Only a pull to refresh spins: not loading the next page, nor a new search showing the previous results meanwhile.
  const refreshing = membersQ.isRefetching && !membersQ.isFetchingNextPage && !membersQ.isPlaceholderData;
  const error = membersQ.isError ? "Couldn't load members. Pull down to try again." : null;
  const counts: Record<MemberFilter, number | undefined> = {
    all: allCountQ.data,
    active: activeCountQ.data,
    expiring: expiringCountQ.data,
    expired: expiredCountQ.data,
  };

  const refresh = () => {
    membersQ.refetch();
    allCountQ.refetch();
    activeCountQ.refetch();
    if (showDetails) expiringCountQ.refetch();
    expiredCountQ.refetch();
  };

  const loadMore = () => {
    if (membersQ.hasNextPage && !membersQ.isFetchingNextPage) membersQ.fetchNextPage();
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <AppLoader />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Tapping the header closes the search keyboard, which otherwise covers the tab bar. */}
      <Pressable onPress={Keyboard.dismiss} accessible={false}>
        <StaffHeader title="Members" subtitle={counts.all === undefined ? undefined : `${counts.all} total`} />
      </Pressable>

      {/* Search bar */}
      <View style={styles.searchWrapper}>
        <Icon name="search-outline" size={16} color={COLORS.textMuted} />
        <TextInput
          style={styles.searchInput}
          // Trainers can only search by name (the API matches details only for members.details).
          placeholder={showDetails ? 'Search name, membership # or email' : 'Search by name'}
          placeholderTextColor={COLORS.textMuted}
          value={search}
          onChangeText={setSearch}
          clearButtonMode="while-editing"
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      {/* Filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        style={styles.chipsScroll}
        keyboardShouldPersistTaps="handled"
      >
        {filters.map((f) => {
          const active = filter === f.key;
          const statusTint =
            f.key === 'expiring' ? COLORS.suspended : f.key === 'expired' ? COLORS.expired : undefined;
          return (
            <TouchableOpacity
              key={f.key}
              onPress={() => setFilter(f.key)}
              activeOpacity={0.8}
              style={[
                styles.chip,
                active
                  ? { backgroundColor: COLORS.primary, borderColor: COLORS.primary }
                  : null,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  active ? styles.chipTextActive : statusTint ? { color: statusTint } : null,
                ]}
              >
                {f.label}
                {counts[f.key] !== undefined ? (
                  <Text style={active ? styles.chipCountActive : styles.chipCount}> {counts[f.key]}</Text>
                ) : null}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {/* Member list */}
      <FlatList
        data={members}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <View style={index < members.length - 1 ? styles.rowBorder : undefined}>
            <MemberRow
              item={item}
              showDetails={showDetails}
              onPress={() => router.push({ pathname: '/(staff)/member/[id]', params: { id: item.id } })}
            />
          </View>
        )}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={COLORS.primary} />
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          membersQ.isFetchingNextPage ? <ActivityIndicator style={styles.footerLoader} color={COLORS.primary} /> : null
        }
        ListEmptyComponent={
          error ? null : (
            <View style={styles.empty}>
              <Icon name="people-outline" size={48} color={COLORS.border} />
              <Text style={styles.emptyText}>
                {search.trim() || filter !== 'all' ? 'No members match this view' : 'No members yet'}
              </Text>
            </View>
          )
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        // Scrolling the results closes the search keyboard, which otherwise covers the tab bar.
        keyboardDismissMode="on-drag"
        style={styles.list}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  centered: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.control,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
    minHeight: 44,
  },
  searchInput: { flex: 1, alignSelf: 'stretch', fontSize: 14, color: COLORS.text, ...FONT.regular },

  // Filter chips
  chipsScroll: { flexGrow: 0, marginBottom: SPACING.md },
  chipsRow: { paddingHorizontal: SPACING.lg, gap: SPACING.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipText: { fontSize: 13, color: COLORS.textSecondary, ...FONT.semibold },
  chipTextActive: { color: COLORS.onPrimary },
  chipCount: { color: COLORS.textMuted, ...FONT.medium },
  chipCountActive: { color: COLORS.onPrimary + 'B3', ...FONT.medium },

  errorBox: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
  },
  errorText: { color: COLORS.error, fontSize: 13 },

  list: { flex: 1 },
  listContent: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.xxl },

  // Row
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: SPACING.sm },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: { fontSize: 13, color: COLORS.primary, ...FONT.semibold },
  rowInfo: { flex: 1, minWidth: 0 },
  memberName: { fontSize: 14, color: COLORS.text, ...FONT.medium },
  memberSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  rowRight: { alignItems: 'flex-end', gap: 4 },
  rowStatusStacked: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: SPACING.sm,
    rowGap: 4,
    marginTop: SPACING.xs,
  },
  statusBadge: { borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 3 },
  statusText: { fontSize: 10, ...FONT.semibold },
  expiryText: { fontSize: 11, color: COLORS.textMuted, ...FONT.regular },

  footerLoader: { paddingVertical: SPACING.lg },

  // Empty
  empty: { alignItems: 'center', paddingTop: SPACING.xxl, gap: SPACING.sm },
  emptyText: { fontSize: 14, color: COLORS.textSecondary, ...FONT.regular, marginTop: 4, textAlign: 'center' },
});
