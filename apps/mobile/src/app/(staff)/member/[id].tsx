import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator, Modal, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { TextInput } from '../../../components/TextInput';
import { Text } from '../../../components/Text';
import { AVATAR_INITIALS_MAX_FONT_SCALE } from '../../../theme/typography';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppLoader } from '../../../components/AppLoader';
import {
  useGymPlans,
  useReactivateMember,
  useRenewMembership,
  useStaffMember,
  useStaffRenewals,
  useSuspendMember,
} from '../../../hooks/staff';
import { STAFF_COLORS as COLORS, SPACING, RADIUS, FONT } from '../../../constants/theme';
import { Icon, useToast } from '../../../components/ui';
import { formatApiError } from '../../../lib/format-error';
import type { MembershipPlan, RenewalRecord } from '../../../types';
import { useAuth } from '../../../context/AuthContext';
import { MemberErrorCode, Permission, RenewalErrorCode } from '../../../constants/enums';
import { useEquippedBadgesMap } from '../../../hooks/badges';
import { useIsLargeText } from '../../../hooks/large-text';
import { BadgeStack } from '../../../components/badges/BadgeStack';
import { enumLabel } from '../../../lib/enum-label';
import { formatMoney, paymentMethodLabel } from '../../../lib/money';

const STATUS_COLOR: Record<string, string> = {
  ACTIVE: COLORS.active,
  EXPIRED: COLORS.expired,
  SUSPENDED: COLORS.suspended,
};

function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function isExpired(iso: string): boolean {
  return new Date(iso) < new Date();
}

function formatPrice(n: number): string {
  return `₱${Number(n).toLocaleString('en-PH', { maximumFractionDigits: 2 })}`;
}

/** What to tell staff when a renewal fails. */
function renewErrorMessage(err: unknown): string {
  switch ((err as { code?: string } | null)?.code) {
    case RenewalErrorCode.MISSING_PLAN_ID:
      return 'This member has no plan. Choose a plan for the renewal.';
    case RenewalErrorCode.PLAN_NOT_FOUND:
      return 'That plan is no longer offered. Choose another plan.';
    default:
      return formatApiError(err, 'Could not process renewal');
  }
}

// ─── Renew Modal ─────────────────────────────────────────────────────────────

interface RenewModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (dto: {
    amountPaid: number;
    planId?: string;
    paymentMethod?: string;
    notes?: string;
  }) => Promise<void>;
  currentPlanId?: string;
  submitting: boolean;
}

function RenewModal({ visible, onClose, onSubmit, currentPlanId, submitting }: RenewModalProps) {
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [notes, setNotes] = useState('');
  const [planId, setPlanId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const isLargeText = useIsLargeText();

  // A renewal runs for a plan's duration. Without a plan, or when theirs is no longer offered, staff pick one;
  // otherwise the API renews the member's own plan.
  const plansQ = useGymPlans(visible);
  const activePlans = (plansQ.data ?? []).filter((p) => p.isActive !== false);
  const needsPlan =
    !currentPlanId || (plansQ.isSuccess && !activePlans.some((p) => p.id === currentPlanId));

  const pickPlan = (plan: MembershipPlan) => {
    setPlanId(plan.id);
    setError(null);
    // The plan's price is the usual amount; staff can still change it.
    if (!amount.trim()) setAmount(String(plan.price));
  };

  const reset = () => {
    setPlanId(null);
    setAmount('');
    setPaymentMethod('');
    setNotes('');
    setError(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (needsPlan && !planId) {
      setError('Choose a plan for this renewal');
      return;
    }
    const parsed = parseFloat(amount);
    if (!amount.trim() || isNaN(parsed) || parsed <= 0) {
      setError('Enter a valid amount paid');
      return;
    }
    setError(null);
    await onSubmit({
      amountPaid: parsed,
      planId: needsPlan && planId ? planId : undefined,
      paymentMethod: paymentMethod.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    reset();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.modalOverlay, { paddingTop: insets.top + SPACING.sm }]}
      >
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={handleClose} />
        <View style={styles.modalSheet}>
          {/* Handle */}
          <View style={styles.handle} />

          <ScrollView style={styles.modalScroll} keyboardShouldPersistTaps="handled">
            <Text style={styles.modalTitle}>Renew membership</Text>

            {error && (
              <View style={styles.modalError}>
                <Text style={styles.modalErrorText}>{error}</Text>
              </View>
            )}

            {needsPlan && (
              <>
                <Text style={styles.fieldLabel}>Plan *</Text>
                {plansQ.isLoading ? (
                  <ActivityIndicator color={COLORS.primary} style={styles.plansLoader} />
                ) : plansQ.isError ? (
                  <TouchableOpacity onPress={() => plansQ.refetch()} accessibilityRole="button">
                    <Text style={styles.planHint}>Couldn&apos;t load plans. Tap to try again.</Text>
                  </TouchableOpacity>
                ) : activePlans.length === 0 ? (
                  <Text style={styles.planHint}>No active plans. Add one on the web dashboard first.</Text>
                ) : (
                  // The whole sheet scrolls at large text sizes, so the list doesn't need its own small window there.
                  <ScrollView
                    style={isLargeText ? undefined : styles.planScroll}
                    contentContainerStyle={styles.planList}
                    nestedScrollEnabled
                  >
                    {activePlans.map((plan) => {
                      const selected = plan.id === planId;
                      return (
                        <TouchableOpacity
                          key={plan.id}
                          style={[styles.planOption, selected && { borderColor: COLORS.primary }]}
                          onPress={() => pickPlan(plan)}
                          activeOpacity={0.75}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: selected }}
                          accessibilityLabel={`${plan.name}, ${plan.durationDays} days, ${formatPrice(plan.price)}`}
                        >
                          <Text style={styles.planName} numberOfLines={1} expandAtLargeText>{plan.name}</Text>
                          <Text style={styles.planMeta}>
                            {plan.durationDays} days · {formatPrice(plan.price)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}
              </>
            )}

            <Text style={styles.fieldLabel}>Amount paid *</Text>
            <TextInput
              style={styles.fieldInput}
              placeholder="e.g. 1500"
              placeholderTextColor={COLORS.textMuted}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              returnKeyType="next"
            />

            <Text style={styles.fieldLabel}>Payment method</Text>
            <TextInput
              style={styles.fieldInput}
              placeholder="Cash, card, GCash…"
              placeholderTextColor={COLORS.textMuted}
              value={paymentMethod}
              onChangeText={setPaymentMethod}
              returnKeyType="next"
              autoCapitalize="words"
            />

            <Text style={styles.fieldLabel}>Notes (optional)</Text>
            <TextInput
              style={[styles.fieldInput, styles.fieldInputMulti]}
              placeholder="Any notes about this renewal"
              placeholderTextColor={COLORS.textMuted}
              value={notes}
              onChangeText={setNotes}
              multiline
              numberOfLines={3}
              returnKeyType="done"
            />

            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: COLORS.primary }, submitting && styles.submitBtnDisabled]}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={COLORS.onPrimary} />
              ) : (
                <Text style={styles.submitBtnText}>Confirm renewal</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.cancelBtn} onPress={handleClose} disabled={submitting}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ─── Renewal Row ─────────────────────────────────────────────────────────────

function RenewalRow({ record }: { record: RenewalRecord }) {
  // At the accessibility sizes who renewed and when go under the amount, which otherwise gets squeezed to a sliver.
  const stacked = useIsLargeText();
  return (
    <View style={stacked ? styles.renewalRowStacked : styles.renewalRow}>
      <View style={stacked ? styles.renewalColumn : styles.renewalLeft}>
        <Text style={styles.renewalAmount}>
          {formatMoney(record.amountPaid)}
          {record.paymentMethod ? ` · ${paymentMethodLabel(record.paymentMethod)}` : ''}
        </Text>
        <Text style={styles.renewalDates}>
          {formatShortDate(record.previousExpiry)} → {formatShortDate(record.newExpiry)}
        </Text>
        {record.notes ? <Text style={styles.renewalNotes}>{record.notes}</Text> : null}
      </View>
      <View style={stacked ? styles.renewalColumn : styles.renewalRight}>
        <Text style={styles.renewalBy}>{record.renewedByUser.fullName}</Text>
        <Text style={styles.renewalAt}>{formatShortDate(record.renewedAt)}</Text>
      </View>
    </View>
  );
}

// ─── Main Screen ─────────────────────────────────────────────────────────────

/** What a trainer sees: who the member is and whether their membership is active, plus their badges. */
function BasicMemberView({ name, userId, status, statusColor }: { name: string; userId: string; status: string; statusColor: string }) {
  const router = useRouter();
  const equippedQ = useEquippedBadgesMap();
  const badges = equippedQ.data?.get(userId) ?? [];
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back to members"
        >
          <Icon name="chevron-back" size={24} color={COLORS.text} />
          <Text style={styles.backLabel}>Members</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.profileSection}>
        <View style={[styles.bigAvatar, { borderColor: COLORS.primary }]}>
          <Text maxFontSizeMultiplier={AVATAR_INITIALS_MAX_FONT_SCALE} style={[styles.bigAvatarText, { color: COLORS.primary }]}>{getInitials(name)}</Text>
        </View>
        <Text style={styles.fullName}>{name}</Text>
        <BadgeStack badges={badges} size={22} />
      </View>
      <View style={styles.statusCard}>
        <View style={styles.statusRow}>
          <Text style={styles.cardLabel}>Status</Text>
          <View style={[styles.statusBadge, { borderColor: statusColor }]}>
            <Text style={[styles.statusBadgeText, { color: statusColor }]}>{enumLabel(status)}</Text>
          </View>
        </View>
      </View>
      <Text style={styles.basicNote}>Contact details, plan and payments are only visible to the owner and front desk.</Text>
    </ScrollView>
  );
}

export default function MemberDetailScreen() {
  const toast = useToast();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { can } = useAuth();
  // At the accessibility sizes the Status card's pairs go one per row, so dates wrap at spaces, not mid-month.
  const largeText = useIsLargeText();
  const infoCellStyle = [styles.infoCell, largeText && styles.infoCellStacked];
  // Trainers see a member's name and status only; the API leaves everything else out.
  const seesDetails = can(Permission.MEMBERS_DETAILS);
  const memberQ = useStaffMember(id);
  const renewalsQ = useStaffRenewals(id, seesDetails);
  const suspendMutation = useSuspendMember();
  const reactivateMutation = useReactivateMember();
  const renewMutation = useRenewMembership(id ?? '');

  const member = memberQ.data ?? null;
  const renewals: RenewalRecord[] = renewalsQ.data ?? [];
  const isLoading = memberQ.isLoading || (seesDetails && renewalsQ.isLoading);
  const error =
    (memberQ.error as { message?: string } | null)?.message ??
    (renewalsQ.error as { message?: string } | null)?.message ??
    null;
  const actionLoading = suspendMutation.isPending || reactivateMutation.isPending;
  const renewSubmitting = renewMutation.isPending;
  const [renewModalOpen, setRenewModalOpen] = useState(false);

  const handleSuspend = () => {
    if (!member) return;
    Alert.alert(
      'Suspend member',
      `Suspend ${member.user.fullName}? They will not be able to check in.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Suspend',
          style: 'destructive',
          onPress: () => {
            suspendMutation.mutate(member.id, {
              onSuccess: () => toast.show(`${member.user.fullName} suspended`),
              onError: (err: unknown) => toast.show(formatApiError(err, 'Failed to suspend member'), { tone: 'error' }),
            });
          },
        },
      ],
    );
  };

  const handleReactivate = () => {
    if (!member) return;
    reactivateMutation.mutate(member.id, {
      onSuccess: () => toast.show(`${member.user.fullName} reactivated`),
      onError: (err: unknown) => {
        if ((err as { code?: string }).code === MemberErrorCode.MEMBERSHIP_EXPIRED) {
          toast.show('Their membership has expired. Renew it to make them active again.', { tone: 'error' });
          return;
        }
        toast.show(formatApiError(err, 'Failed to reactivate member'), { tone: 'error' });
      },
    });
  };

  const handleRenew = async (dto: {
    amountPaid: number;
    planId?: string;
    paymentMethod?: string;
    notes?: string;
  }) => {
    if (!member) return;
    try {
      await renewMutation.mutateAsync(dto);
      setRenewModalOpen(false);
      toast.show('Membership renewed');
    } catch (err) {
      // The renewal sheet is still open here and would hide a toast, so this stays an alert.
      Alert.alert('Renewal failed', renewErrorMessage(err));
      throw err;
    }
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <AppLoader />
      </View>
    );
  }

  if (error || !member) {
    return (
      <View style={styles.centered}>
        <Icon name="alert-circle-outline" size={48} color={COLORS.error} />
        <Text style={styles.errorMsg}>{error ?? 'Member not found'}</Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backLink}>
          <Text style={[styles.backLinkText, { color: COLORS.primary }]}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const statusColor = STATUS_COLOR[member.status] ?? COLORS.textMuted;

  if (!seesDetails) {
    return <BasicMemberView name={member.user.fullName} userId={member.user.id} status={member.status} statusColor={statusColor} />;
  }

  const expired = isExpired(member.expiryDate);
  const canRenew = can(Permission.MEMBERS_RENEW);
  const canSuspend = can(Permission.MEMBERS_SUSPEND) && member.status === 'ACTIVE';
  const canReactivate = can(Permission.MEMBERS_SUSPEND) && (member.status === 'SUSPENDED' || member.status === 'EXPIRED');

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Back header */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back to members"
          >
            <Icon name="chevron-back" size={24} color={COLORS.text} />
            <Text style={styles.backLabel}>Members</Text>
          </TouchableOpacity>
        </View>

        {/* Profile header */}
        <View style={styles.profileSection}>
          <View style={[styles.bigAvatar, { borderColor: COLORS.primary }]}>
            <Text maxFontSizeMultiplier={AVATAR_INITIALS_MAX_FONT_SCALE} style={[styles.bigAvatarText, { color: COLORS.primary }]}>{getInitials(member.user.fullName)}</Text>
          </View>
          <Text style={styles.fullName}>{member.user.fullName}</Text>
          <Text style={styles.profileEmail}>{member.user.email}</Text>
          {member.user.phone ? (
            <Text style={styles.profilePhone}>{member.user.phone}</Text>
          ) : null}
          <Text style={styles.membershipNumber}>{member.membershipNumber}</Text>
        </View>

        {/* Status card */}
        <View style={styles.statusCard}>
          <View style={styles.statusRow}>
            <Text style={styles.cardLabel}>Status</Text>
            <View style={[styles.statusBadge, { borderColor: statusColor }]}>
              <Text style={[styles.statusBadgeText, { color: statusColor }]}>
                {enumLabel(member.status)}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.infoGrid}>
            <View style={infoCellStyle}>
              <Text style={styles.infoLabel}>Expiry</Text>
              <Text style={[styles.infoValue, expired && member.status !== 'SUSPENDED' && styles.infoValueExpired]}>
                {formatDate(member.expiryDate)}
              </Text>
            </View>
            <View style={infoCellStyle}>
              <Text style={styles.infoLabel}>Joined</Text>
              <Text style={styles.infoValue}>{formatDate(member.joinedAt)}</Text>
            </View>
            <View style={infoCellStyle}>
              <Text style={styles.infoLabel}>Plan</Text>
              <Text style={styles.infoValue} numberOfLines={2} expandAtLargeText>
                {member.membershipPlan?.name ?? 'None'}
              </Text>
            </View>
            {member.membershipPlan && (
              <View style={infoCellStyle}>
                <Text style={styles.infoLabel}>Duration</Text>
                <Text style={styles.infoValue}>{member.membershipPlan.durationDays} days</Text>
              </View>
            )}
          </View>
        </View>

        {/* Actions */}
        {(canRenew || canSuspend || canReactivate) && <Text style={styles.sectionLabel}>Actions</Text>}
        {(canRenew || canSuspend || canReactivate) && (
        <View style={styles.actionsCard}>
          {canRenew && (
            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => setRenewModalOpen(true)}
              disabled={actionLoading}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Renew membership"
              accessibilityState={{ disabled: actionLoading }}
            >
              <View style={styles.actionIconWrap}>
                <Icon name="refresh-outline" size={20} color={COLORS.primary} />
              </View>
              <Text style={styles.actionText}>Renew membership</Text>
              <Icon name="chevron-forward" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}

          {canRenew && (canSuspend || canReactivate) && <View style={styles.divider} />}

          {canSuspend && (
            <TouchableOpacity
              style={styles.actionRow}
              onPress={handleSuspend}
              disabled={actionLoading}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Suspend member"
              accessibilityState={{ disabled: actionLoading }}
            >
              <View style={[styles.actionIconWrap, styles.actionIconWarning]}>
                {actionLoading ? (
                  <ActivityIndicator size="small" color={COLORS.warning} />
                ) : (
                  <Icon name="pause-circle-outline" size={20} color={COLORS.warning} />
                )}
              </View>
              <Text style={[styles.actionText, styles.actionTextWarning]}>Suspend member</Text>
              <Icon name="chevron-forward" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}

          {canReactivate && (
            <TouchableOpacity
              style={styles.actionRow}
              onPress={handleReactivate}
              disabled={actionLoading}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Reactivate member"
              accessibilityState={{ disabled: actionLoading }}
            >
              <View style={[styles.actionIconWrap, styles.actionIconActive]}>
                {actionLoading ? (
                  <ActivityIndicator size="small" color={COLORS.primary} />
                ) : (
                  <Icon name="play-circle-outline" size={20} color={COLORS.primary} />
                )}
              </View>
              <Text style={styles.actionText}>Reactivate member</Text>
              <Icon name="chevron-forward" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>
        )}

        {/* Renewal history */}
        <Text style={styles.sectionLabel}>Renewal history</Text>
        {renewals.length === 0 ? (
          <View style={styles.emptyCard}>
            <Icon name="receipt-outline" size={32} color={COLORS.border} />
            <Text style={styles.emptyText}>No renewals yet</Text>
          </View>
        ) : (
          <View style={styles.renewalList}>
            {renewals.map((record, index) => (
              <View key={record.id} style={index < renewals.length - 1 ? styles.divider : undefined}>
                <RenewalRow record={record} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <RenewModal
        visible={renewModalOpen}
        onClose={() => setRenewModalOpen(false)}
        onSubmit={handleRenew}
        currentPlanId={member.membershipPlan?.id}
        submitting={renewSubmitting}
      />
    </>
  );
}

const styles = StyleSheet.create({
  basicNote: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', marginTop: SPACING.md, paddingHorizontal: SPACING.lg },
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingBottom: SPACING.xxl },
  centered: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  errorMsg: { fontSize: 15, color: COLORS.textSecondary, ...FONT.regular, textAlign: 'center' },
  backLink: { marginTop: SPACING.sm },
  backLinkText: { fontSize: 14, color: COLORS.primary, ...FONT.medium },

  // Top bar
  topBar: {
    paddingTop: Platform.OS === 'ios' ? 52 : SPACING.lg,
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    minHeight: 44,
  },
  backLabel: { fontSize: 16, color: COLORS.text, ...FONT.regular },

  // Profile header
  profileSection: {
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.lg,
    gap: 4,
  },
  bigAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  bigAvatarText: { fontSize: 24, color: COLORS.primary, ...FONT.bold },
  fullName: { fontSize: 22, color: COLORS.text, ...FONT.bold, textAlign: 'center' },
  profileEmail: { fontSize: 13, color: COLORS.textMuted, ...FONT.regular },
  profilePhone: { fontSize: 13, color: COLORS.textMuted, ...FONT.regular },
  membershipNumber: {
    fontSize: 12,
    color: COLORS.textSecondary,
    ...FONT.medium,
    marginTop: 2,
    letterSpacing: 0.4,
  },

  // Status card
  statusCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.lg,
    overflow: 'hidden',
    padding: SPACING.md,
  },
  // Wraps, so at the large text sizes the second item drops under the first instead of breaking words.
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  cardLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    ...FONT.semibold,
  },
  statusBadge: {
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusBadgeText: { fontSize: 11, ...FONT.semibold },

  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: SPACING.sm },

  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  infoCell: { minWidth: '44%', flex: 1 },
  infoCellStacked: { minWidth: '100%' },
  infoLabel: { fontSize: 11, color: COLORS.textMuted, ...FONT.regular, marginBottom: 3 },
  infoValue: { fontSize: 14, color: COLORS.text, ...FONT.medium },
  infoValueExpired: { color: COLORS.expired },

  // Section label
  sectionLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    ...FONT.semibold,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
  },

  // Actions card
  actionsCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.lg,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
    gap: SPACING.sm,
  },
  actionIconWrap: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconWarning: { backgroundColor: COLORS.warningBg },
  actionIconActive: { backgroundColor: COLORS.successBg },
  actionText: { flex: 1, fontSize: 15, color: COLORS.text, ...FONT.medium },
  actionTextWarning: { color: COLORS.warning },

  // Renewal history
  renewalList: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    marginHorizontal: SPACING.lg,
    overflow: 'hidden',
    padding: SPACING.md,
  },
  renewalRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    gap: SPACING.sm,
  },
  renewalRowStacked: { paddingVertical: 10, gap: SPACING.xs },
  renewalLeft: { flex: 1, gap: 3 },
  renewalColumn: { gap: 3 },
  renewalAmount: { fontSize: 14, color: COLORS.text, ...FONT.medium },
  renewalDates: { fontSize: 12, color: COLORS.textMuted, ...FONT.regular },
  renewalNotes: { fontSize: 12, color: COLORS.textSecondary, ...FONT.regular, fontStyle: 'italic' },
  renewalRight: { alignItems: 'flex-end', gap: 3 },
  renewalBy: { fontSize: 12, color: COLORS.textSecondary, ...FONT.regular },
  renewalAt: { fontSize: 11, color: COLORS.textMuted, ...FONT.regular },

  emptyCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    marginHorizontal: SPACING.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyText: { fontSize: 14, color: COLORS.textSecondary, ...FONT.regular, textAlign: 'center' },

  // Renew modal
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(7, 26, 46, 0.6)',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingBottom: Platform.OS === 'ios' ? 40 : SPACING.xl,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    flexShrink: 1,
  },
  // Shrinks with the sheet when the form is taller than the screen (large text, keyboard up), then scrolls.
  modalScroll: { flexGrow: 0, flexShrink: 1 },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  modalTitle: {
    fontSize: 18,
    color: COLORS.text,
    ...FONT.bold,
    marginBottom: SPACING.md,
  },
  modalError: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.md,
  },
  modalErrorText: { color: COLORS.error, fontSize: 13 },

  fieldLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    ...FONT.medium,
    marginBottom: 6,
    marginTop: SPACING.sm,
  },
  fieldInput: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.text,
    ...FONT.regular,
  },
  fieldInputMulti: {
    minHeight: 72,
    textAlignVertical: 'top',
    paddingTop: 11,
  },

  submitBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.control,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: SPACING.lg,
    justifyContent: 'center',
  },
  submitBtnDisabled: { opacity: 0.6 },
  submitBtnText: { fontSize: 15, color: COLORS.onPrimary, ...FONT.semibold, textAlign: 'center' },

  plansLoader: { paddingVertical: SPACING.sm },
  planHint: { fontSize: 13, color: COLORS.textSecondary, ...FONT.regular, paddingVertical: SPACING.xs },
  // A gym with many plans scrolls here instead of pushing Confirm off screen.
  planScroll: { maxHeight: 180, flexGrow: 0 },
  planList: { gap: SPACING.xs },
  planOption: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  planName: { fontSize: 14, color: COLORS.text, ...FONT.medium },
  planMeta: { fontSize: 12, color: COLORS.textMuted, ...FONT.regular, marginTop: 2 },

  cancelBtn: {
    alignItems: 'center',
    paddingVertical: SPACING.md,
    marginTop: SPACING.xs,
  },
  cancelBtnText: { fontSize: 14, color: COLORS.textMuted, ...FONT.regular },
});
