import React, { useCallback, useRef, useState } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, TouchableOpacity, Modal, KeyboardAvoidingView, Platform, Pressable } from 'react-native';
import { TextInput } from '../../../components/TextInput';
import { Text } from '../../../components/Text';
import { AVATAR_INITIALS_MAX_FONT_SCALE } from '../../../theme/typography';
import { useIsLargeText } from '../../../hooks/large-text';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { AppLoader } from '../../../components/AppLoader';
import { StaffHeader } from '../../../components/StaffHeader';
import {
  useActiveCheckIns,
  useCheckInManual,
  useCheckInQrScan,
  useCheckOut,
  useStaffMemberSearch,
} from '../../../hooks/staff';
import { useAuth } from '../../../context/AuthContext';
import { Permission } from '../../../constants/enums';
import { useDebouncedValue } from '../../../lib/use-debounced-value';
import { STAFF_COLORS as COLORS, SPACING, RADIUS, FONT } from '../../../constants/theme';
import type { StaffCheckIn, MemberListItem } from '../../../types';
import { Icon } from '../../../components/ui';

/** How many matches the search sheet lists; typing more narrows them down. */
const SEARCH_RESULTS_LIMIT = 20;
const SEARCH_DEBOUNCE_MS = 300;

function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function formatElapsed(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function statusColor(status: MemberListItem['status']): string {
  if (status === 'ACTIVE') return COLORS.active;
  if (status === 'SUSPENDED') return COLORS.suspended;
  return COLORS.expired;
}

// ─── Active check-in row ────────────────────────────────────────────────────

function CheckInRow({
  item,
  onCheckOut,
  checkingOut,
}: {
  item: StaffCheckIn;
  onCheckOut: (id: string) => void;
  checkingOut: boolean;
}) {
  // At the accessibility sizes Out goes under the text, so the membership number gets the row's width.
  const largeText = useIsLargeText();
  const outButton = (
    <TouchableOpacity
      style={[styles.outBtn, largeText && styles.outBtnStacked]}
      onPress={() => onCheckOut(item.id)}
      disabled={checkingOut}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel="Out"
      accessibilityHint={`Checks out ${item.member.user.fullName}`}
      accessibilityState={{ disabled: checkingOut, busy: checkingOut }}
    >
      {checkingOut ? (
        <ActivityIndicator size="small" color={COLORS.textMuted} />
      ) : (
        <>
          <Icon name="log-out-outline" size={16} color={COLORS.textSecondary} />
          <Text style={styles.outBtnText}>Out</Text>
        </>
      )}
    </TouchableOpacity>
  );
  return (
    <View style={styles.row}>
      <View style={styles.avatar}>
        <Text maxFontSizeMultiplier={AVATAR_INITIALS_MAX_FONT_SCALE} style={[styles.avatarText, { color: COLORS.primary }]}>{getInitials(item.member.user.fullName)}</Text>
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowName} numberOfLines={1} expandAtLargeText>{item.member.user.fullName}</Text>
        <Text style={styles.rowSub}>
          {[item.member.membershipNumber, `In at ${formatTime(item.checkedInAt)}`, formatElapsed(item.checkedInAt)].filter(Boolean).join(' · ')}
        </Text>
        {largeText && outButton}
      </View>
      {!largeText && outButton}
    </View>
  );
}

// ─── Member search row (inside modal) ───────────────────────────────────────

function MemberRow({
  item,
  onCheckIn,
  isLoading,
}: {
  item: MemberListItem;
  onCheckIn: (id: string) => void;
  isLoading: boolean;
}) {
  return (
    <TouchableOpacity
      style={styles.memberRow}
      onPress={() => onCheckIn(item.id)}
      disabled={isLoading}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Check in ${item.user.fullName}`}
      accessibilityState={{ busy: isLoading }}
    >
      <View style={styles.memberAvatar}>
        <Text maxFontSizeMultiplier={AVATAR_INITIALS_MAX_FONT_SCALE} style={[styles.memberAvatarText, { color: COLORS.primary }]}>{getInitials(item.user.fullName)}</Text>
      </View>
      <View style={styles.memberInfo}>
        <Text style={styles.memberName} numberOfLines={1} expandAtLargeText>{item.user.fullName}</Text>
        {item.membershipNumber ? <Text style={styles.memberSub}>{item.membershipNumber}</Text> : null}
      </View>
      <View style={[styles.statusDot, { backgroundColor: statusColor(item.status) }]} />
      {isLoading ? (
        <ActivityIndicator size="small" color={COLORS.primary} style={{ marginLeft: 8 }} />
      ) : (
        <Icon name="add-circle-outline" size={24} color={COLORS.primary} />
      )}
    </TouchableOpacity>
  );
}

// ─── QR Scanner ──────────────────────────────────────────────────────────────

function QrScannerTab({
  onSuccess,
  onError,
}: {
  onSuccess: () => void;
  onError: (msg: string) => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const scannedRef = useRef(false);
  const qrScanMutation = useCheckInQrScan();

  const handleBarcode = useCallback(
    async ({ data }: { data: string }) => {
      if (scannedRef.current || scanning) return;
      scannedRef.current = true;
      setScanning(true);
      try {
        await qrScanMutation.mutateAsync(data);
        onSuccess();
      } catch (err: unknown) {
        const e = err as { code?: string; message?: string };
        const msg =
          e.code === 'ALREADY_CHECKED_IN' ? 'Member is already checked in' :
          e.code === 'MEMBER_NOT_ACTIVE'   ? 'Member is not active' :
          e.code === 'MEMBERSHIP_EXPIRED'  ? 'Membership has expired' :
          e.code === 'INVALID_QR'          ? 'Invalid or expired QR code' :
          e.message ?? 'Failed to check in member';
        onError(msg);
        setTimeout(() => { scannedRef.current = false; setScanning(false); }, 2000);
      }
    },
    [qrScanMutation, onSuccess, onError, scanning],
  );

  if (!permission) return <ActivityIndicator color={COLORS.primary} style={{ marginTop: SPACING.xl }} />;

  if (!permission.granted) {
    return (
      <View style={styles.cameraPermission}>
        <Icon name="camera-outline" size={48} color={COLORS.textMuted} />
        <Text style={styles.cameraPermissionText}>Camera access is needed to scan QR codes</Text>
        <TouchableOpacity style={[styles.permissionBtn, { backgroundColor: COLORS.primary }]} onPress={requestPermission}>
          <Text style={styles.permissionBtnText}>Allow camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.scannerWrap}>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={scanning ? undefined : handleBarcode}
      />
      <View style={styles.scannerOverlay}>
        <View style={styles.scannerFrame}>
          <View style={[styles.corner, styles.cornerTL, { borderColor: COLORS.primary }]} />
          <View style={[styles.corner, styles.cornerTR, { borderColor: COLORS.primary }]} />
          <View style={[styles.corner, styles.cornerBL, { borderColor: COLORS.primary }]} />
          <View style={[styles.corner, styles.cornerBR, { borderColor: COLORS.primary }]} />
        </View>
      </View>
      {scanning && (
        <View style={styles.scanningIndicator}>
          <ActivityIndicator color={COLORS.text} size="small" />
          <Text style={styles.scanningText}>Checking in…</Text>
        </View>
      )}
      <Text style={styles.scanHint}>Point the camera at a member's QR code</Text>
    </View>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export default function CheckInsScreen() {

  const activeListQ = useActiveCheckIns();
  const checkOutMutation = useCheckOut();
  const checkInManualMutation = useCheckInManual();

  const activeList: StaffCheckIn[] = activeListQ.data ?? [];
  const listLoading = activeListQ.isLoading;
  const refreshing = activeListQ.isRefetching;
  const listError = (activeListQ.error as { message?: string } | null)?.message ?? null;
  const checkingOutId = checkOutMutation.isPending
    ? checkOutMutation.variables ?? null
    : null;

  const checkingInId = checkInManualMutation.isPending
    ? checkInManualMutation.variables ?? null
    : null;

  const [modalVisible, setModalVisible] = useState(false);
  const [modalTab, setModalTab] = useState<'search' | 'scan'>('scan');
  const [searchQuery, setSearchQuery] = useState('');
  const [checkInError, setCheckInError] = useState<string | null>(null);
  const { can } = useAuth();
  // The API matches membership numbers only for members.details; trainers search by name.
  const searchesDetails = can(Permission.MEMBERS_DETAILS);

  // The API searches the whole gym; the sheet only loads members while its Search tab is open.
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), SEARCH_DEBOUNCE_MS);
  const membersQ = useStaffMemberSearch(debouncedSearch, {
    limit: SEARCH_RESULTS_LIMIT,
    enabled: modalVisible && modalTab === 'search',
  });
  const members: MemberListItem[] = membersQ.data?.data ?? [];

  const handleCheckOut = (checkinId: string) => {
    checkOutMutation.mutate(checkinId);
  };

  const openModal = () => {
    setModalVisible(true);
    setModalTab('scan');
    setCheckInError(null);
    setSearchQuery('');
  };

  const closeModal = () => {
    setModalVisible(false);
    setSearchQuery('');
    setCheckInError(null);
  };

  const handleQrSuccess = useCallback(() => {
    closeModal();
  }, []);

  const handleQrError = useCallback((msg: string) => {
    setCheckInError(msg);
  }, []);

  const handleCheckIn = async (memberId: string) => {
    setCheckInError(null);
    try {
      await checkInManualMutation.mutateAsync(memberId);
      closeModal();
    } catch (err: unknown) {
      const e = err as { message?: string; code?: string };
      const msg =
        e.code === 'ALREADY_CHECKED_IN' ? 'Member is already checked in' :
        e.code === 'MEMBER_NOT_ACTIVE'   ? 'Member is not active' :
        e.code === 'MEMBERSHIP_EXPIRED'  ? 'Membership has expired' :
        e.message ?? 'Failed to check in member';
      setCheckInError(msg);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      {/* Header */}
      <StaffHeader
        title="Check-ins"
        subtitle={`${activeList.length} active`}
        borderBottom
        right={
          <TouchableOpacity
            style={[styles.checkInFab, { backgroundColor: COLORS.primary }]}
            onPress={openModal}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Check in"
          >
            <Icon name="person-add-outline" size={20} color={COLORS.onPrimary} />
            <Text style={styles.checkInFabText}>Check in</Text>
          </TouchableOpacity>
        }
      />

      {/* Active list */}
      {listLoading ? (
        <View style={styles.centered}>
          <AppLoader />
        </View>
      ) : listError ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{listError}</Text>
          <TouchableOpacity onPress={() => activeListQ.refetch()} style={styles.retryBtn}>
            <Text style={[styles.retryText, { color: COLORS.primary }]}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={activeList}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => activeListQ.refetch()}
              tintColor={COLORS.primary}
            />
          }
          contentContainerStyle={activeList.length === 0 ? styles.listEmpty : styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Icon name="checkmark-circle-outline" size={48} color={COLORS.border} />
              <Text style={styles.emptyTitle}>No one checked in</Text>
              <Text style={styles.emptySub}>Tap "Check in" to add a member</Text>
            </View>
          }
          renderItem={({ item }) => (
            <CheckInRow
              item={item}
              onCheckOut={handleCheckOut}
              checkingOut={checkingOutId === item.id}
            />
          )}
        />
      )}

      {/* Check-in modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          style={styles.modalWrap}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={styles.modalBackdrop} onPress={closeModal} />

          <View style={styles.modalSheet}>
            {/* Handle bar */}
            <View style={styles.modalHandle} />

            {/* Modal header */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Check in member</Text>
              <TouchableOpacity onPress={closeModal} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                <Icon name="close" size={24} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Tab switcher */}
            <View style={styles.modalTabs}>
              <TouchableOpacity
                style={[styles.modalTab, modalTab === 'scan' && { borderBottomColor: COLORS.primary, borderBottomWidth: 2 }]}
                onPress={() => { setModalTab('scan'); setCheckInError(null); }}
                accessibilityRole="tab"
                accessibilityLabel="Scan QR"
                accessibilityState={{ selected: modalTab === 'scan' }}
              >
                <Icon name="qr-code-outline" size={16} color={modalTab === 'scan' ? COLORS.primary : COLORS.textMuted} />
                <Text style={[styles.modalTabText, modalTab === 'scan' && { color: COLORS.primary }]}>Scan QR</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalTab, modalTab === 'search' && { borderBottomColor: COLORS.primary, borderBottomWidth: 2 }]}
                onPress={() => { setModalTab('search'); setCheckInError(null); }}
                accessibilityRole="tab"
                accessibilityLabel="Search"
                accessibilityState={{ selected: modalTab === 'search' }}
              >
                <Icon name="search-outline" size={16} color={modalTab === 'search' ? COLORS.primary : COLORS.textMuted} />
                <Text style={[styles.modalTabText, modalTab === 'search' && { color: COLORS.primary }]}>Search</Text>
              </TouchableOpacity>
            </View>

            {/* Error banner */}
            {checkInError && (
              <View style={styles.modalError}>
                <Icon name="warning-outline" size={16} color={COLORS.warning} />
                <Text style={styles.modalErrorText}>{checkInError}</Text>
              </View>
            )}

            {/* QR scanner */}
            {modalTab === 'scan' && (
              <QrScannerTab onSuccess={handleQrSuccess} onError={handleQrError} />
            )}

            {/* Member search */}
            {modalTab === 'search' && (
              <>
                <View style={styles.searchRow}>
                  <Icon name="search-outline" size={20} color={COLORS.textMuted} style={styles.searchIcon} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder={searchesDetails ? 'Name or membership number' : 'Name'}
                    placeholderTextColor={COLORS.textMuted}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    autoCorrect={false}
                    autoCapitalize="none"
                  />
                  {searchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityRole="button" accessibilityLabel="Clear search">
                      <Icon name="close-circle" size={20} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  )}
                </View>

                {membersQ.isLoading ? (
                  <View style={styles.modalLoading}>
                    <ActivityIndicator color={COLORS.primary} />
                  </View>
                ) : membersQ.isError ? (
                  <View style={styles.modalEmpty}>
                    <Text style={styles.modalEmptyText}>Couldn&apos;t load members.</Text>
                    <TouchableOpacity onPress={() => membersQ.refetch()} style={styles.retryBtn} accessibilityRole="button">
                      <Text style={[styles.retryText, { color: COLORS.primary }]}>Try again</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <FlatList
                    data={members}
                    keyExtractor={(item) => item.id}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="on-drag"
                    contentContainerStyle={styles.memberListContent}
                    ItemSeparatorComponent={() => <View style={styles.separator} />}
                    ListEmptyComponent={
                      <View style={styles.modalEmpty}>
                        <Text style={styles.modalEmptyText}>
                          {searchQuery ? 'No members match your search' : 'No members found'}
                        </Text>
                      </View>
                    }
                    renderItem={({ item }) => (
                      <MemberRow
                        item={item}
                        onCheckIn={handleCheckIn}
                        isLoading={checkingInId === item.id}
                      />
                    )}
                  />
                )}
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },

  checkInFab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.control,
    paddingHorizontal: 14,
    paddingVertical: 9,
    justifyContent: 'center',
  },
  checkInFabText: { fontSize: 14, color: COLORS.onPrimary, ...FONT.semibold },

  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACING.sm },
  errorText: { color: COLORS.error, fontSize: 14, textAlign: 'center' },
  retryBtn: { marginTop: 4 },
  retryText: { color: COLORS.primary, fontSize: 14, ...FONT.medium },

  listContent: { paddingVertical: SPACING.sm },
  listEmpty: { flex: 1 },
  separator: { height: 1, backgroundColor: COLORS.border, marginHorizontal: SPACING.lg },

  // Active check-in row
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: 14,
    gap: SPACING.sm,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 14, color: COLORS.primary, ...FONT.semibold },
  rowInfo: { flex: 1, minWidth: 0 },
  rowName: { fontSize: 15, color: COLORS.text, ...FONT.medium },
  rowSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  outBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.control,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 52,
    justifyContent: 'center',
  },
  outBtnStacked: { alignSelf: 'flex-start', marginTop: SPACING.sm },
  outBtnText: { fontSize: 12, color: COLORS.textSecondary, ...FONT.medium },

  // Empty state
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
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(7, 26, 46, 0.6)',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingBottom: Platform.OS === 'ios' ? 34 : 16,
    maxHeight: '82%',
  },
  modalHandle: {
    width: 36,
    height: 4,
    backgroundColor: COLORS.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  // Takes the width Close leaves, so it wraps instead of pushing Close off the sheet.
  modalTitle: { flex: 1, fontSize: 17, color: COLORS.text, ...FONT.semibold },

  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.control,
    marginHorizontal: SPACING.lg,
    marginVertical: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    gap: SPACING.xs,
  },
  searchIcon: { marginLeft: 4 },
  searchInput: {
    flex: 1,
    minHeight: 44,
    fontSize: 15,
    color: COLORS.text,
    ...FONT.regular,
  },

  modalError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warning,
    borderRadius: RADIUS.sm,
    padding: SPACING.sm,
  },
  modalErrorText: { fontSize: 13, color: COLORS.warning, ...FONT.regular, flex: 1 },

  modalLoading: { paddingVertical: SPACING.xl, alignItems: 'center' },

  memberListContent: { paddingBottom: SPACING.lg },

  // Member row
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: 12,
    gap: SPACING.sm,
  },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: { fontSize: 13, color: COLORS.primary, ...FONT.semibold },
  memberInfo: { flex: 1 },
  memberName: { fontSize: 14, color: COLORS.text, ...FONT.medium },
  memberSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },

  modalEmpty: { paddingVertical: SPACING.xl, paddingHorizontal: SPACING.lg, alignItems: 'center' },
  modalEmptyText: { fontSize: 14, color: COLORS.textMuted, ...FONT.regular, textAlign: 'center' },

  // Modal tabs
  modalTabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  modalTabText: {
    fontSize: 14,
    ...FONT.semibold,
    color: COLORS.textMuted,
  },

  // QR scanner
  scannerWrap: {
    height: 320,
    margin: SPACING.lg,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    backgroundColor: COLORS.background,
    position: 'relative',
  },
  camera: { flex: 1 },
  scannerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scannerFrame: {
    width: 200,
    height: 200,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: COLORS.text,
    borderWidth: 3,
  },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 4 },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 4 },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 4 },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 4 },
  scanningIndicator: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  scanningText: { color: COLORS.text, fontSize: 14, ...FONT.medium },
  scanHint: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    textAlign: 'center',
    color: COLORS.textSecondary,
    fontSize: 12,
    ...FONT.regular,
    paddingBottom: 10,
  },

  // Camera permission
  cameraPermission: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  cameraPermissionText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    ...FONT.regular,
  },
  permissionBtn: {
    paddingVertical: 10,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.control,
    justifyContent: 'center',
    alignItems: 'center',
  },
  permissionBtnText: { fontSize: 14, color: COLORS.onPrimary, ...FONT.semibold },
});
