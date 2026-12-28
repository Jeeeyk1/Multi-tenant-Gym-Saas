import React, { memo, useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { TextInput } from '../TextInput';
import Animated, { FadeInDown, FadeOutDown, useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { LibraryMuscle } from '../../constants/enums';
import { ROUTINE_LIMITS } from '../../constants/routine-limits';
import { FONT, RADIUS, SIZE, SPACING } from '../../constants/theme';
import { useExerciseLibrarySearch } from '../../hooks/exercise-library';
import { useIsLargeText } from '../../hooks/large-text';
import { enumLabel } from '../../lib/enum-label';
import { exerciseMeta } from '../../lib/exercise-format';
import { haptic } from '../../lib/haptics';
import { useDebouncedValue } from '../../lib/use-debounced-value';
import { Text } from '../Text';
import { Button, EmptyState, Icon, PressableScale, Skeleton } from '../ui';
import { PHOTO_ASPECT_RATIO } from './ExercisePhotos';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import type { LibraryExercise } from '../../types';

const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_MAX_LENGTH = 80;
const SKELETON_ROWS = 7;
const THUMBNAIL_WIDTH = 66;
/** The pick order fits the 26 pt check circle (22 pt inside its border) up to this scale. */
const CHECK_NUMBER_MAX_FONT_SCALE = 1.2;
/** Muscle chips in the order people train them most: chest, back, shoulders, legs, arms, core, then the rest. */
const MUSCLES: LibraryMuscle[] = [
  LibraryMuscle.CHEST,
  LibraryMuscle.LATS,
  LibraryMuscle.MIDDLE_BACK,
  LibraryMuscle.LOWER_BACK,
  LibraryMuscle.SHOULDERS,
  LibraryMuscle.TRAPS,
  LibraryMuscle.QUADRICEPS,
  LibraryMuscle.HAMSTRINGS,
  LibraryMuscle.GLUTES,
  LibraryMuscle.CALVES,
  LibraryMuscle.BICEPS,
  LibraryMuscle.TRICEPS,
  LibraryMuscle.FOREARMS,
  LibraryMuscle.ABDOMINALS,
  LibraryMuscle.ABDUCTORS,
  LibraryMuscle.ADDUCTORS,
  LibraryMuscle.NECK,
];

interface ExercisePickerProps {
  visible: boolean;
  onClose: () => void;
  /** Called with the picked exercises in the order they were picked. */
  onAdd: (exercises: LibraryExercise[]) => void;
  /** Exercises already in the workout, tagged "Added" (they can still be added again). */
  addedIds: ReadonlySet<string>;
  /** How many more exercises the workout can hold. */
  remaining: number;
}

/**
 * Full-screen sheet for picking library exercises: search, muscle filter, multi-select.
 * The Modal unmounts its content when closed, so each opening starts with a clean search and selection.
 */
export function ExercisePicker({ visible, onClose, onAdd, addedIds, remaining }: ExercisePickerProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {/* A page sheet has its own safe area (no notch at the top), so it measures its own insets. */}
      <SafeAreaProvider>
        <PickerContent onClose={onClose} onAdd={onAdd} addedIds={addedIds} remaining={remaining} />
      </SafeAreaProvider>
    </Modal>
  );
}

function PickerContent({ onClose, onAdd, addedIds, remaining }: Omit<ExercisePickerProps, 'visible'>) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const largeText = useIsLargeText();
  // The Add button floats at the bottom; on iOS the page sheet doesn't resize for the keyboard, so lift
  // the button above it. Android's modal window already resizes.
  const keyboard = useAnimatedKeyboard();
  const footerLift = useAnimatedStyle(() => ({
    transform: [{ translateY: LIFT_FOR_KEYBOARD ? -Math.max(0, keyboard.height.value - insets.bottom) : 0 }],
  }));

  const [searchText, setSearchText] = useState('');
  const [muscle, setMuscle] = useState<LibraryMuscle | null>(null);
  const [selected, setSelected] = useState<LibraryExercise[]>([]);
  const search = useDebouncedValue(searchText.trim(), SEARCH_DEBOUNCE_MS);

  const libraryQ = useExerciseLibrarySearch({ search, primaryMuscle: muscle });
  const exercises = useMemo(() => libraryQ.data?.pages.flatMap((p) => p.data) ?? [], [libraryQ.data]);
  const hasFilters = search !== '' || muscle !== null;
  const isFull = selected.length >= remaining;
  const orderById = useMemo(() => new Map(selected.map((e, i) => [e.id, i + 1])), [selected]);

  // Stable across selections so memoised rows only re-render when their own props change.
  const toggle = useCallback(
    (exercise: LibraryExercise) => {
      setSelected((prev) => {
        if (prev.some((e) => e.id === exercise.id)) return prev.filter((e) => e.id !== exercise.id);
        if (prev.length >= remaining) return prev;
        return [...prev, exercise];
      });
    },
    [remaining],
  );

  const clearFilters = () => {
    setSearchText('');
    setMuscle(null);
  };

  const loadMore = () => {
    // While a new search loads, the list still shows the previous results; paging those would mix the two.
    if (
      libraryQ.hasNextPage &&
      !libraryQ.isPlaceholderData &&
      !libraryQ.isFetching &&
      !libraryQ.isFetchNextPageError
    ) {
      libraryQ.fetchNextPage();
    }
  };

  const renderItem = ({ item, index }: { item: LibraryExercise; index: number }) => {
    const order = orderById.get(item.id) ?? null;
    // The API returns common exercises first, so a heading marks where each group starts.
    const heading =
      index === 0 && item.isCommon
        ? 'Popular'
        : !item.isCommon && index > 0 && exercises[index - 1].isCommon
          ? 'All exercises'
          : null;
    return (
      <>
        {heading ? (
          <Text variant="label" style={styles.groupHeading} accessibilityRole="header">
            {heading}
          </Text>
        ) : null}
        <ExercisePickerRow
          exercise={item}
          order={order}
          added={addedIds.has(item.id)}
          canSelect={order !== null || !isFull}
          onToggle={toggle}
          styles={styles}
        />
      </>
    );
  };

  const renderBody = () => {
    if (libraryQ.isLoading) {
      return (
        <View style={styles.listContent}>
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <View key={i} style={styles.skeletonRow}>
              <Skeleton width={THUMBNAIL_WIDTH} height={THUMBNAIL_WIDTH / PHOTO_ASPECT_RATIO} radius={RADIUS.sm} />
              <View style={styles.skeletonText}>
                <Skeleton width="75%" height={14} radius={RADIUS.sm} />
                <Skeleton width="40%" height={12} radius={RADIUS.sm} />
              </View>
            </View>
          ))}
        </View>
      );
    }
    if (libraryQ.isError && exercises.length === 0) {
      return (
        <EmptyState
          icon="cloud-offline-outline"
          tone="error"
          title="Couldn't load exercises"
          message="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => libraryQ.refetch() }}
        />
      );
    }
    if (exercises.length === 0) {
      return (
        <EmptyState
          icon="search-outline"
          title="No exercises found"
          message="Try another name or muscle."
          action={hasFilters ? { label: 'Clear filters', onPress: clearFilters } : undefined}
        />
      );
    }
    return (
      <FlatList
        data={exercises}
        keyExtractor={(e) => e.id}
        renderItem={renderItem}
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + FOOTER_SPACE }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        initialNumToRender={12}
        ListFooterComponent={
          libraryQ.isFetchingNextPage ? (
            <ActivityIndicator style={styles.footerSpinner} color={theme.accentText} />
          ) : libraryQ.isFetchNextPageError ? (
            <View style={styles.footerError}>
              <Text variant="label" style={{ color: C.textMuted }}>
                Couldn&apos;t load more exercises
              </Text>
              <Button label="Try again" variant="secondary" size="compact" onPress={() => libraryQ.fetchNextPage()} />
            </View>
          ) : null
        }
      />
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + SPACING.md }]}>
      <View style={styles.header}>
        <Text variant="h2" style={styles.title} accessibilityRole="header">
          Add exercises
        </Text>
        <PressableScale onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
          <Icon name="close" size={24} color={C.text} />
        </PressableScale>
      </View>

      <View style={styles.searchBox}>
        <Icon name="search" size={20} color={C.textMuted} />
        <TextInput
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search exercises"
          placeholderTextColor={C.textMuted}
          style={styles.searchInput}
          maxLength={SEARCH_MAX_LENGTH}
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search exercises"
        />
        {libraryQ.isPlaceholderData ? <ActivityIndicator size="small" color={C.textMuted} /> : null}
        {searchText ? (
          <PressableScale onPress={() => setSearchText('')} style={styles.clear} accessibilityRole="button" accessibilityLabel="Clear search">
            <Icon name="close-circle" size={20} color={C.textMuted} />
          </PressableScale>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        style={styles.chipsScroll}
        keyboardShouldPersistTaps="handled"
      >
        <MuscleChip label="All" selected={muscle === null} onPress={() => setMuscle(null)} />
        {MUSCLES.map((m) => (
          <MuscleChip key={m} label={enumLabel(m)} selected={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
        ))}
      </ScrollView>

      <View style={styles.body}>{renderBody()}</View>

      <Animated.View style={[styles.footerDock, footerLift]} pointerEvents="box-none">
        {selected.length > 0 ? (
          <Animated.View
            entering={FadeInDown.springify().damping(18)}
            exiting={FadeOutDown}
            style={[styles.footer, { paddingBottom: insets.bottom + SPACING.sm }]}
          >
            {isFull ? (
              <Text variant="caption" style={styles.fullNote}>
                {`A workout can hold up to ${ROUTINE_LIMITS.maxExercises} exercises`}
              </Text>
            ) : null}
            <Button
              label={`Add ${selected.length} ${selected.length === 1 ? 'exercise' : 'exercises'}`}
              // At the accessibility sizes the stacked icon makes the button tall enough to hide the list.
              icon={largeText ? undefined : 'add'}
              onPress={() => onAdd(selected)}
            />
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const LIFT_FOR_KEYBOARD = Platform.OS === 'ios';

/** Room left under the list so the last row can scroll above the floating Add button. */
const FOOTER_SPACE = SIZE.buttonMember + SPACING.xl;

function MuscleChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  const C = theme.colors;
  return (
    <PressableScale
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[
        chipStyles.chip,
        { borderColor: selected ? theme.primary : C.border, backgroundColor: selected ? theme.primary : C.surface },
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
    >
      <Text style={[chipStyles.text, { color: selected ? theme.onPrimary : C.text }]}>{label}</Text>
    </PressableScale>
  );
}

const chipStyles = StyleSheet.create({
  chip: {
    minHeight: SIZE.input,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md - 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontSize: 13, ...FONT.semibold },
});

interface ExercisePickerRowProps {
  exercise: LibraryExercise;
  /** 1-based pick order when selected, shown in the check circle. */
  order: number | null;
  added: boolean;
  /** False once the workout is full; tapping then gives an error haptic instead of selecting. */
  canSelect: boolean;
  onToggle: (exercise: LibraryExercise) => void;
  /** The picker's styles, made once per theme and shared by every row. */
  styles: PickerStyles;
}

const ExercisePickerRow = memo(function ExercisePickerRow({
  exercise,
  order,
  added,
  canSelect,
  onToggle,
  styles,
}: ExercisePickerRowProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const selected = order !== null;
  const meta = exerciseMeta(exercise);

  return (
    <PressableScale
      onPress={() => {
        if (canSelect) haptic.tap();
        else haptic.error();
        onToggle(exercise);
      }}
      style={[styles.row, selected && { borderColor: theme.primary, backgroundColor: theme.primaryMuted }]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[exercise.name, meta, added ? 'already in this workout' : null].filter(Boolean).join(', ')}
    >
      <ExerciseThumbnail uri={exercise.imageUrls[0]} width={THUMBNAIL_WIDTH} />
      <View style={styles.rowBody}>
        <Text style={styles.rowName} numberOfLines={2} expandAtLargeText>
          {exercise.name}
        </Text>
        <View style={styles.rowMetaLine}>
          <Text variant="caption" style={{ color: C.textMuted, flexShrink: 1 }} numberOfLines={1} expandAtLargeText>
            {meta}
          </Text>
          {added ? (
            <View style={styles.addedTag}>
              <Text style={styles.addedText}>Added</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View
        style={[
          styles.check,
          selected ? { backgroundColor: theme.primary, borderColor: theme.primary } : { borderColor: C.border },
        ]}
      >
        {selected ? (
          <Text style={[styles.checkText, { color: theme.onPrimary }]} maxFontSizeMultiplier={CHECK_NUMBER_MAX_FONT_SCALE}>
            {order}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
});

type PickerStyles = ReturnType<typeof makeStyles>;

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: C.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.md,
      marginBottom: SPACING.sm,
    },
    // Shrinks and wraps so the Close button always stays on screen.
    title: { flex: 1, color: C.text },
    close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -SPACING.sm },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      // Grows with the text at the large sizes instead of clipping it.
      minHeight: SIZE.input,
      marginHorizontal: SPACING.md,
      paddingHorizontal: SPACING.sm + 4,
      borderRadius: RADIUS.control,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    searchInput: { flex: 1, alignSelf: 'stretch', fontSize: 15, color: C.text, ...FONT.regular },
    clear: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -SPACING.xs },
    chipsScroll: { flexGrow: 0 },
    chips: { gap: SPACING.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm + 4 },
    body: { flex: 1 },
    listContent: { paddingHorizontal: SPACING.md, gap: SPACING.sm },
    groupHeading: { color: C.textMuted, marginTop: SPACING.sm, marginBottom: SPACING.xs },
    skeletonRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 4,
      padding: SPACING.sm,
      borderRadius: RADIUS.xl,
      backgroundColor: C.surface,
    },
    skeletonText: { flex: 1, gap: SPACING.sm },
    footerSpinner: { paddingVertical: SPACING.lg },
    footerError: { alignItems: 'center', gap: SPACING.sm, paddingVertical: SPACING.lg },
    footerDock: { position: 'absolute', left: 0, right: 0, bottom: 0 },
    footer: {
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.sm,
      gap: SPACING.xs,
      backgroundColor: C.background,
    },
    fullNote: { color: C.textMuted, textAlign: 'center' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 4,
      padding: SPACING.sm,
      paddingRight: SPACING.md,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    rowBody: { flex: 1, minWidth: 0, gap: 2 },
    rowName: { fontSize: 15, color: C.text, ...FONT.semibold },
    rowMetaLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACING.sm },
    addedTag: { paddingHorizontal: SPACING.sm - 2, paddingVertical: 1, borderRadius: RADIUS.pill, backgroundColor: theme.primaryMuted },
    addedText: { fontSize: 11, color: C.text, ...FONT.semibold },
    check: {
      width: 26,
      height: 26,
      borderRadius: 13,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkText: { fontSize: 13, ...FONT.bold, fontVariant: ['tabular-nums'] },
  });
}
