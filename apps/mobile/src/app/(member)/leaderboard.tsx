import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '../../components/Text';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import {
  useExercises,
  useLeaderboard,
  useMyPrs,
  useSubmitPr,
  useUploadLeaderboardPhoto,
} from '../../hooks/leaderboard';
import { useEquippedBadgesMap } from '../../hooks/badges';
import { BadgeStack } from '../../components/badges/BadgeStack';
import { EquippedBadgesSheet } from '../../components/badges/EquippedBadgesSheet';
import type { EquippedBadge, Exercise, LeaderboardEntry, PrSubmission } from '../../types';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { enumLabel } from '../../lib/enum-label';
import { parseWeight } from '../../lib/units';
import { PR_LIMITS } from '../../constants/workout-limits';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Gold / silver / bronze for the top-three medal icons.
const MEDAL_COLORS = ['#FBBF24', '#CBD5E1', '#CD7F32'];

// ─── Submit PR Modal ──────────────────────────────────────────────────────────

function SubmitPrModal({
  visible,
  exercises,
  onClose,
  onSubmitted,
}: {
  visible: boolean;
  exercises: Exercise[];
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const { theme } = useTheme();
  const C = theme.colors;
  const uploadPhoto = useUploadLeaderboardPhoto();
  const submitPr = useSubmitPr();
  const [step, setStep] = useState<'form' | 'uploading' | 'submitting'>('form');
  const [exerciseId, setExerciseId] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [reps, setReps] = useState('');
  const [notes, setNotes] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        modalRoot: { flex: 1, backgroundColor: C.background },
        modalHeader: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: SPACING.md,
          paddingTop: Platform.OS === 'ios' ? SPACING.lg : SPACING.md,
          paddingBottom: SPACING.md,
          borderBottomWidth: 1,
          borderBottomColor: C.border,
        },
        modalHeaderBtn: { minWidth: 64, paddingVertical: 4 },
        modalTitle: { fontSize: 17, ...FONT.semibold, color: C.text },
        modalCancel: { fontSize: 16, color: C.textSecondary },
        modalSave: { fontSize: 16, ...FONT.semibold, textAlign: 'right' },
        modalContent: { padding: SPACING.md, gap: SPACING.xs, paddingBottom: SPACING.xxl },

        errorBanner: { backgroundColor: C.errorBg, borderRadius: RADIUS.xl, padding: SPACING.md, marginBottom: SPACING.sm },
        errorBannerText: { color: C.error, fontSize: 13 },

        fieldLabel: { color: C.textSecondary, fontSize: 12, ...FONT.semibold, marginBottom: SPACING.xs },
        input: {
          backgroundColor: C.surface,
          borderRadius: RADIUS.control,
          borderWidth: 1,
          borderColor: C.border,
          paddingHorizontal: SPACING.md,
          paddingVertical: SPACING.sm,
          color: C.text,
          fontSize: 15,
          ...FONT.medium,
        },

        est1rmBadge: {
          borderRadius: RADIUS.md,
          borderWidth: 1,
          paddingVertical: SPACING.sm,
          paddingHorizontal: SPACING.md,
          marginVertical: SPACING.xs,
          alignItems: 'center',
        },
        est1rmText: { fontSize: 16, ...FONT.bold },

        exerciseChip: {
          paddingHorizontal: SPACING.md,
          paddingVertical: 8,
          borderRadius: RADIUS.pill,
          backgroundColor: C.surface,
          borderWidth: 1,
          borderColor: C.border,
        },
        exerciseChipText: { fontSize: 13, color: C.textSecondary, ...FONT.semibold },

        photoPreviewWrap: { position: 'relative', borderRadius: RADIUS.md, overflow: 'hidden', marginTop: SPACING.xs },
        photoPreview: { width: '100%', height: 200, borderRadius: RADIUS.md },
        photoRemove: { position: 'absolute', top: SPACING.sm, right: SPACING.sm },
        photoBtn: {
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: SPACING.xs,
          borderWidth: 1,
          borderRadius: RADIUS.button,
          paddingVertical: SPACING.md,
          backgroundColor: C.surface,
        },
        photoBtnText: { fontSize: 14, ...FONT.medium },
      }),
    [C],
  );

  useEffect(() => {
    if (visible) {
      setStep('form');
      setExerciseId('');
      setWeightKg('');
      setReps('');
      setNotes('');
      setPhotoUri(null);
      setError(null);
    }
  }, [visible]);

  async function pickPhoto() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Photo access needed', 'Allow photo access in Settings to attach proof of your lift.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      allowsEditing: true,
      aspect: [4, 3],
    });
    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
    }
  }

  async function takePhoto() {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Camera access needed', 'Allow camera access in Settings to record proof of your lift.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.8,
      allowsEditing: true,
      aspect: [4, 3],
    });
    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
    }
  }

  // "61,5" is 61.5 kg: parseWeight accepts a comma, which parseFloat would cut off.
  const w = parseWeight(weightKg, 'kg');
  const r = /^\d+$/.test(reps.trim()) ? Number(reps.trim()) : null;

  async function handleSubmit() {
    if (!exerciseId) { setError('Please select an exercise.'); return; }
    if (w === null || w < PR_LIMITS.minWeightKg || w > PR_LIMITS.maxWeightKg) {
      setError(`Enter a weight between ${PR_LIMITS.minWeightKg} and ${PR_LIMITS.maxWeightKg} kg.`);
      return;
    }
    if (r === null || r < PR_LIMITS.minReps || r > PR_LIMITS.maxReps) {
      setError(`Enter reps between ${PR_LIMITS.minReps} and ${PR_LIMITS.maxReps}.`);
      return;
    }
    if (!photoUri) { setError('A photo is required.'); return; }

    setError(null);
    setStep('uploading');

    try {
      const { url } = await uploadPhoto.mutateAsync(photoUri);
      setStep('submitting');
      await submitPr.mutateAsync({
        exerciseId,
        weightKg: w,
        reps: r,
        photoUrl: url,
        notes: notes.trim() || undefined,
      });
      onSubmitted();
      onClose();
    } catch (e: unknown) {
      const err = e as { message?: string };
      setError(err.message ?? 'Submission failed. Please try again.');
      setStep('form');
    }
  }

  const busy = step !== 'form';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={busy ? undefined : onClose}
    >
      <KeyboardAvoidingView
        style={styles.modalRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={styles.modalHeader}>
          <Pressable onPress={busy ? undefined : onClose} style={styles.modalHeaderBtn}>
            <Text style={[styles.modalCancel, busy && { opacity: 0.4 }]}>Cancel</Text>
          </Pressable>
          <Text style={styles.modalTitle}>Submit PR</Text>
          <Pressable onPress={busy ? undefined : handleSubmit} style={[styles.modalHeaderBtn, busy && { opacity: 0.5 }]}>
            <Text style={[styles.modalSave, { color: theme.primary }]}>
              {step === 'uploading' ? 'Uploading…' : step === 'submitting' ? 'Sending…' : 'Submit'}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.modalContent}
          keyboardShouldPersistTaps="handled"
        >
          {error && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          )}

          {/* Exercise picker */}
          <Text style={styles.fieldLabel}>Exercise</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: SPACING.md }}>
            <View style={{ flexDirection: 'row', gap: SPACING.xs, paddingRight: SPACING.md }}>
              {exercises.map((ex) => (
                <Pressable
                  key={ex.id}
                  onPress={() => setExerciseId(ex.id)}
                  style={[
                    styles.exerciseChip,
                    exerciseId === ex.id && { backgroundColor: theme.primary, borderColor: theme.primary },
                  ]}
                >
                  <Text style={[styles.exerciseChipText, exerciseId === ex.id && { color: theme.onPrimary }]}>
                    {ex.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>

          {/* Weight + Reps */}
          <View style={{ flexDirection: 'row', gap: SPACING.md, marginBottom: SPACING.md }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>Weight (kg)</Text>
              <TextInput
                style={styles.input}
                value={weightKg}
                onChangeText={setWeightKg}
                keyboardType="decimal-pad"
                placeholder="e.g. 100"
                placeholderTextColor={C.textMuted}
                accessibilityLabel="Weight in kilograms"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>Reps</Text>
              <TextInput
                style={styles.input}
                value={reps}
                onChangeText={setReps}
                keyboardType="number-pad"
                placeholder="e.g. 5"
                placeholderTextColor={C.textMuted}
                accessibilityLabel="Reps"
              />
            </View>
          </View>

          {/* 1RM Preview */}
          {w !== null && r !== null && (
            <View style={[styles.est1rmBadge, { backgroundColor: theme.primary + '15', borderColor: theme.primary + '40' }]}>
              <Text style={[styles.est1rmText, { color: theme.primary }]}>
                Est. 1RM: {(w * (1 + r / 30)).toFixed(1)} kg
              </Text>
            </View>
          )}

          {/* Notes */}
          <Text style={[styles.fieldLabel, { marginTop: SPACING.md }]}>Notes (optional)</Text>
          <TextInput
            style={[styles.input, { minHeight: 64, textAlignVertical: 'top' }]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Any notes about this lift…"
            placeholderTextColor={C.textMuted}
            multiline
          />

          {/* Photo */}
          <Text style={[styles.fieldLabel, { marginTop: SPACING.md }]}>Photo (required)</Text>
          {photoUri ? (
            <View style={styles.photoPreviewWrap}>
              <Image source={{ uri: photoUri }} style={styles.photoPreview} resizeMode="cover" />
              <Pressable
                onPress={() => setPhotoUri(null)}
                style={styles.photoRemove}
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
              >
                <Ionicons name="close-circle" size={24} color={C.error} />
              </Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
              <Pressable
                onPress={takePhoto}
                style={[styles.photoBtn, { borderColor: theme.primary + '60' }]}
                accessibilityRole="button"
                accessibilityLabel="Camera"
              >
                <Ionicons name="camera-outline" size={22} color={theme.primary} />
                <Text style={[styles.photoBtnText, { color: theme.primary }]}>Camera</Text>
              </Pressable>
              <Pressable
                onPress={pickPhoto}
                style={[styles.photoBtn, { borderColor: C.border }]}
                accessibilityRole="button"
                accessibilityLabel="Gallery"
              >
                <Ionicons name="image-outline" size={22} color={C.textSecondary} />
                <Text style={[styles.photoBtnText, { color: C.textSecondary }]}>Gallery</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function LeaderboardScreen() {
  const { theme } = useTheme();
  const C = theme.colors;
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const leaderboardQ = useLeaderboard();
  const exercisesQ = useExercises();
  const myPrsQ = useMyPrs();
  const equippedBadgesQ = useEquippedBadgesMap();

  const leaderboard = leaderboardQ.data ?? [];
  const exercises: Exercise[] = exercisesQ.data ?? [];
  const myPrs: PrSubmission[] = myPrsQ.data ?? [];
  const equippedBadges = equippedBadgesQ.data;
  const loading = leaderboardQ.isLoading || exercisesQ.isLoading || myPrsQ.isLoading;
  const refreshing =
    leaderboardQ.isRefetching || exercisesQ.isRefetching || myPrsQ.isRefetching;

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [badgeOwner, setBadgeOwner] = useState<{ name: string; badges: EquippedBadge[] } | null>(null);
  const [tab, setTab] = useState<'board' | 'mine'>('board');
  const [submitVisible, setSubmitVisible] = useState(false);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        root: { flex: 1, backgroundColor: C.background },
        centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.background },

        header: {
          paddingHorizontal: SPACING.md,
          paddingBottom: 0,
        },
        titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.md },
        // 44pt tap area, pulled left so the chevron lines up with the content edge.
        backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
        pageTitle: {
          fontSize: 24,
          ...FONT.bold,
          color: C.text,
        },
        tabRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.border },
        tab: {
          flex: 1,
          paddingBottom: SPACING.sm,
          alignItems: 'center',
          borderBottomWidth: 2,
          borderBottomColor: 'transparent',
        },
        tabText: { fontSize: 14, color: C.textSecondary, ...FONT.medium },

        exercisePicker: { paddingVertical: SPACING.md },
        exerciseTab: {
          paddingHorizontal: SPACING.md,
          paddingVertical: 8,
          borderRadius: RADIUS.pill,
          backgroundColor: C.surface,
          borderWidth: 1,
          borderColor: C.border,
        },
        exerciseTabText: { fontSize: 13, color: C.textSecondary, ...FONT.semibold },

        card: {
          marginHorizontal: SPACING.md,
          marginBottom: SPACING.md,
          backgroundColor: C.surface,
          borderRadius: RADIUS.xl,
          borderWidth: 1,
          borderColor: C.border,
          padding: SPACING.md,
          gap: SPACING.sm,
        },
        cardTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.xs },
        cardTitle: { fontSize: 16, ...FONT.semibold, color: C.text },
        cardSubTitle: { fontSize: 11, color: C.textMuted },

        rankRow: {
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: SPACING.sm,
          borderBottomWidth: 1,
          borderBottomColor: C.border + '60',
          gap: SPACING.sm,
        },
        rankMedal: { width: 30, alignItems: 'center', justifyContent: 'center' },
        rankNumber: { fontSize: 14, color: C.textSecondary, ...FONT.semibold },
        rankNameWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
        rankName: { flexShrink: 1, fontSize: 14, color: C.text, ...FONT.medium },
        rankStats: { alignItems: 'flex-end' },
        rankORM: { fontSize: 15, ...FONT.bold },
        rankLifted: { fontSize: 11, color: C.textMuted },

        myPrsSection: { padding: SPACING.md, gap: SPACING.sm },
        prCard: {
          backgroundColor: C.surface,
          borderRadius: RADIUS.xl,
          borderWidth: 1,
          borderColor: C.border,
          padding: SPACING.md,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        },
        prCardLeft: { flex: 1 },
        prExerciseName: { fontSize: 15, ...FONT.semibold, color: C.text, marginBottom: 2 },
        prLifted: { fontSize: 13, color: C.textSecondary },
        prDate: { fontSize: 11, color: C.textMuted, marginTop: 2 },
        prCardRight: { alignItems: 'flex-end', gap: 4 },
        prORM: { fontSize: 18, ...FONT.bold },
        prORMLabel: { fontSize: 10, color: C.textMuted },
        statusPill: { paddingHorizontal: SPACING.sm, paddingVertical: 2, borderRadius: RADIUS.pill },
        statusPillText: { fontSize: 10, ...FONT.semibold },

        emptyCard: {
          margin: SPACING.md,
          backgroundColor: C.surface,
          borderRadius: RADIUS.xl,
          borderWidth: 1,
          borderColor: C.border,
          padding: SPACING.xl,
          alignItems: 'center',
          gap: SPACING.xs,
        },
        emptyText: { fontSize: 14, color: C.textSecondary, ...FONT.medium, textAlign: 'center' },
        emptySubText: { fontSize: 12, color: C.textMuted, textAlign: 'center' },

        fab: {
          position: 'absolute',
          right: SPACING.lg,
          bottom: SPACING.xl,
          width: 56,
          height: 56,
          borderRadius: 28,
          alignItems: 'center',
          justifyContent: 'center',
        },
      }),
    [C],
  );

  function handleRefresh() {
    leaderboardQ.refetch();
    exercisesQ.refetch();
    myPrsQ.refetch();
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }

  const current = leaderboard[selectedIdx] ?? null;

  return (
    <View style={styles.root}>
      <ScrollView
        style={{ flex: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} />}
      >
        {/* Header */}
        <View style={[styles.header, { paddingTop: insets.top + SPACING.sm }]}>
          <View style={styles.titleRow}>
            <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back" hitSlop={4}>
              <Ionicons name="chevron-back" size={26} color={C.text} />
            </Pressable>
            <Text style={styles.pageTitle}>Leaderboard</Text>
          </View>
          <View style={styles.tabRow}>
            {(['board', 'mine'] as const).map((t) => (
              <Pressable
                key={t}
                onPress={() => setTab(t)}
                style={[styles.tab, tab === t && { borderBottomColor: theme.primary }]}
              >
                <Text style={[styles.tabText, tab === t && { color: theme.primary, ...FONT.semibold }]}>
                  {t === 'board' ? 'Rankings' : 'My PRs'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {tab === 'board' ? (
          leaderboard.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No leaderboard exercises enabled yet.</Text>
              <Text style={styles.emptySubText}>Ask your gym staff to configure the leaderboard.</Text>
            </View>
          ) : (
            <>
              {/* Exercise selector */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.exercisePicker}
                contentContainerStyle={{ gap: SPACING.xs, paddingHorizontal: SPACING.md }}
              >
                {leaderboard.map((item, idx) => (
                  <Pressable
                    key={item.exercise.id}
                    onPress={() => setSelectedIdx(idx)}
                    style={[
                      styles.exerciseTab,
                      idx === selectedIdx && { backgroundColor: theme.primary, borderColor: theme.primary },
                    ]}
                  >
                    <Text style={[styles.exerciseTabText, idx === selectedIdx && { color: theme.onPrimary }]}>
                      {item.exercise.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              {/* Rankings */}
              {current && (
                <View style={styles.card}>
                  <View style={styles.cardTitleRow}>
                    <Text style={styles.cardTitle}>{current.exercise.name}</Text>
                    <Text style={styles.cardSubTitle}>{enumLabel(current.exercise.category)}</Text>
                  </View>
                  {current.entries.length === 0 ? (
                    <Text style={styles.emptyText}>No approved PRs yet. Be the first!</Text>
                  ) : (
                    current.entries.map((entry: LeaderboardEntry) => {
                      const badges = equippedBadges?.get(entry.member.user.id) ?? [];
                      return (
                        <View key={entry.id} style={styles.rankRow}>
                          <View style={styles.rankMedal}>
                            {entry.rank <= 3 ? (
                              <Ionicons name="medal" size={20} color={MEDAL_COLORS[entry.rank - 1]} />
                            ) : (
                              <Text style={styles.rankNumber}>#{entry.rank}</Text>
                            )}
                          </View>
                          <View style={styles.rankNameWrap}>
                            <Text style={styles.rankName} numberOfLines={1}>
                              {entry.member.user.fullName}
                            </Text>
                            <BadgeStack
                              badges={badges}
                              onPress={() => setBadgeOwner({ name: entry.member.user.fullName, badges })}
                            />
                          </View>
                          <View style={styles.rankStats}>
                            <Text style={[styles.rankORM, { color: theme.primary }]}>
                              {Number(entry.estimated1rm).toFixed(1)} kg
                            </Text>
                            <Text style={styles.rankLifted}>
                              {Number(entry.weightKg)} × {entry.reps}
                            </Text>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              )}
            </>
          )
        ) : (
          /* My PRs tab */
          <View style={styles.myPrsSection}>
            {myPrs.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No submissions yet.</Text>
                <Text style={styles.emptySubText}>Tap the + button to submit your first PR!</Text>
              </View>
            ) : (
              myPrs.map((pr) => (
                <View key={pr.id} style={styles.prCard}>
                  <View style={styles.prCardLeft}>
                    <Text style={styles.prExerciseName}>{pr.exercise.name}</Text>
                    <Text style={styles.prLifted}>
                      {Number(pr.weightKg)} kg × {pr.reps} reps
                    </Text>
                    <Text style={styles.prDate}>{fmtDate(pr.submittedAt)}</Text>
                  </View>
                  <View style={styles.prCardRight}>
                    <Text style={[styles.prORM, { color: theme.primary }]}>
                      {Number(pr.estimated1rm).toFixed(1)} kg
                    </Text>
                    <Text style={styles.prORMLabel}>Est. 1RM</Text>
                    <StatusPill status={pr.status} styles={styles} />
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* Submit PR FAB */}
      <Pressable
        onPress={() => setSubmitVisible(true)}
        style={[styles.fab, { backgroundColor: theme.primary }]}
        accessibilityRole="button"
        accessibilityLabel="Submit a PR"
      >
        <Ionicons name="add" size={28} color={theme.onPrimary} />
      </Pressable>

      <SubmitPrModal
        visible={submitVisible}
        exercises={exercises}
        onClose={() => setSubmitVisible(false)}
        onSubmitted={() => {
          handleRefresh();
          setTab('mine');
        }}
      />

      <EquippedBadgesSheet
        ownerName={badgeOwner?.name ?? null}
        badges={badgeOwner?.badges ?? []}
        onClose={() => setBadgeOwner(null)}
      />
    </View>
  );
}

type LeaderboardStyles = ReturnType<typeof StyleSheet.create<Record<string, object>>>;

function StatusPill({ status, styles }: { status: PrSubmission['status']; styles: LeaderboardStyles }) {
  const { theme } = useTheme();
  const C = theme.colors;
  const map = {
    PENDING:  { label: 'Pending',  bg: C.warningBg,  color: C.warning },
    APPROVED: { label: 'Approved', bg: C.successBg,  color: C.success },
    REJECTED: { label: 'Rejected', bg: C.errorBg,    color: C.error },
  };
  const s = map[status];
  return (
    <View style={[styles.statusPill, { backgroundColor: s.bg }]}>
      <Text style={[styles.statusPillText, { color: s.color }]}>{s.label}</Text>
    </View>
  );
}
