import React from 'react';
import { View, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { AppLoader } from '../../components/AppLoader';
import { StaffHeader } from '../../components/StaffHeader';
import { useGymRenewals } from '../../hooks/staff';
import { STAFF_COLORS as COLORS, SPACING, RADIUS, FONT } from '../../constants/theme';
import type { GymRenewal } from '../../types';
import { formatMoney, paymentMethodLabel } from '../../lib/money';
import { withStaffPermission } from '../../components/StaffPermissionGate';
import { Permission } from '../../constants/enums';
import { Icon } from '../../components/ui';
import { useIsLargeText } from '../../hooks/large-text';


function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function RenewalRow({ item }: { item: GymRenewal }) {
  const largeText = useIsLargeText();
  return (
    <View style={styles.row}>
      <View style={[styles.rowTop, largeText && styles.rowTopStacked]}>
        <Text style={styles.name} numberOfLines={1} expandAtLargeText>{item.member.user.fullName}</Text>
        <Text style={[styles.amount, { color: COLORS.primary }]}>{formatMoney(item.amountPaid)}</Text>
      </View>
      <View style={styles.rowMeta}>
        <Text style={styles.metaText} numberOfLines={1} expandAtLargeText>
          {item.member.membershipPlan?.name ?? 'No plan'}
          {item.paymentMethod ? ` · ${paymentMethodLabel(item.paymentMethod)}` : ''}
        </Text>
        <Text style={styles.metaText}>{formatDate(item.renewedAt)}</Text>
      </View>
      <View style={styles.rowMeta}>
        <Text style={styles.subText}>New expiry {formatDate(item.newExpiry)}</Text>
        <Text style={styles.subText}>by {item.renewedByUser.fullName}</Text>
      </View>
    </View>
  );
}

function StaffRenewalsScreen() {
  const router = useRouter();
  const renewalsQ = useGymRenewals();
  const renewals = renewalsQ.data ?? [];

  return (
    <View style={styles.container}>
      <StaffHeader title="Renewals" onBack={() => router.back()} borderBottom />

      {renewalsQ.isLoading ? (
        <View style={styles.centered}>
          <AppLoader />
        </View>
      ) : (
        <FlatList
          data={renewals}
          keyExtractor={(item) => item.id}
          contentContainerStyle={renewals.length === 0 ? styles.listEmpty : styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshControl={
            <RefreshControl
              refreshing={renewalsQ.isRefetching}
              onRefresh={() => renewalsQ.refetch()}
              tintColor={COLORS.primary}
            />
          }
          renderItem={({ item }) => <RenewalRow item={item} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Icon name="refresh-circle-outline" size={48} color={COLORS.border} />
              <Text style={styles.emptyTitle}>No renewals yet</Text>
              <Text style={styles.emptySub}>Renewals are recorded from a member&apos;s profile.</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },

  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: SPACING.lg },
  listEmpty: { flex: 1 },
  separator: { height: SPACING.md },

  row: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 6,
  },
  rowTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  // A wrapping row shrank a long name beside the amount instead of wrapping the amount, so long words broke.
  rowTopStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: SPACING.xs },
  name: { flexGrow: 1, flexShrink: 1, fontSize: 15, color: COLORS.text, ...FONT.semibold },
  amount: { fontSize: 15, ...FONT.bold },
  // Wraps, so at the large text sizes the second item drops under the first instead of breaking words.
  rowMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  metaText: { fontSize: 13, color: COLORS.textSecondary, ...FONT.regular },
  subText: { fontSize: 12, color: COLORS.textMuted, ...FONT.regular },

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
});

export default withStaffPermission(Permission.MEMBERS_DETAILS, 'Renewals', StaffRenewalsScreen);
