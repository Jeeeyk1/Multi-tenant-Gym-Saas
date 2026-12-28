import React, { memo, useRef, useState } from 'react';
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type TextInput as RNTextInput,
} from 'react-native';
import { TextInput } from '../TextInput';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { WORKOUT_LIMITS } from '../../constants/workout-limits';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { formatLoggedSet } from '../../lib/exercise-format';
import { formatWeight, parseWeight, type WeightUnit } from '../../lib/units';
import { haptic } from '../../lib/haptics';
import { Text } from '../Text';
import { Icon, PressableScale } from '../ui';
import type { ActiveSet, SetMode, SetPatch } from './active-workout';
import type { LoggedSet } from '../../types';

const WEIGHT_STEP: Record<WeightUnit, number> = { kg: 2.5, lb: 5 };
const REPS_STEP = 1;
const SECONDS_STEP = 5;
const DELETE_ACTION_WIDTH = 80;
/** The kg and reps fields have a fixed column width, so their numbers grow less than other text to stay readable. */
const SET_INPUT_MAX_FONT_SCALE = 1.3;
/** Two digits of the 15 pt set number fit the 32 pt column up to this scale (24 pt); a fixed size, not auto-fit. */
const SET_NUMBER_MAX_FONT_SCALE = 1.6;

type Field = 'weight' | 'amount';

interface SetRowProps {
  exerciseKey: string;
  index: number;
  set: ActiveSet;
  /** The row's own mode: a finished set keeps the field it was logged with after the exercise switches. */
  mode: SetMode;
  usesWeight: boolean;
  /** Pre-filled values shown greyed out and saved if the set is ticked untouched. Primitives, so memo works. */
  ghostReps: number | null;
  ghostDurationSeconds: number | null;
  ghostWeightKg: number | null;
  lastTime: LoggedSet | undefined;
  unit: WeightUnit;
  onChange: (exerciseKey: string, setKey: string, patch: SetPatch) => void;
  /** A field lost focus after editing. */
  onEditEnd: (exerciseKey: string, setKey: string) => void;
  onComplete: (exerciseKey: string, setKey: string, fill: SetPatch) => void;
  onUncomplete: (exerciseKey: string, setKey: string) => void;
  onRemove: (exerciseKey: string, setKey: string) => void;
}

function formatAmount(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/** One set: weight and reps (or seconds), with the tick that logs it. Swipe left to delete. */
export const SetRow = memo(function SetRow({
  exerciseKey,
  index,
  set,
  mode,
  usesWeight,
  ghostReps,
  ghostDurationSeconds,
  ghostWeightKg,
  lastTime,
  unit,
  onChange,
  onEditEnd,
  onComplete,
  onUncomplete,
  onRemove,
}: SetRowProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = stylesFor(theme);
  const ghost: SetPatch = { reps: ghostReps, durationSeconds: ghostDurationSeconds, weightKg: ghostWeightKg };
  const amountRef = useRef<RNTextInput>(null);
  // The text being typed, so "62." survives until it's a full number.
  const [editing, setEditing] = useState<{ field: Field; text: string } | null>(null);
  const [focused, setFocused] = useState<Field | null>(null);

  const accessoryId = (field: Field) => `set-${set.key}-${field}`;
  const amountKey = mode === 'time' ? 'durationSeconds' : 'reps';
  const amountMax = mode === 'time' ? WORKOUT_LIMITS.maxDurationSeconds : WORKOUT_LIMITS.maxReps;
  const amountStep = mode === 'time' ? SECONDS_STEP : REPS_STEP;
  const amountUnit = mode === 'time' ? 'seconds' : 'reps';

  const weightText =
    editing?.field === 'weight' ? editing.text : set.weightKg !== null ? formatWeight(set.weightKg, unit) : '';
  const amountText = editing?.field === 'amount' ? editing.text : formatAmount(set[amountKey]);
  const ghostWeight = ghost.weightKg !== null && ghost.weightKg !== undefined ? formatWeight(ghost.weightKg, unit) : '–';
  const ghostAmount = formatAmount(ghost[amountKey]) || '–';

  const changeWeight = (text: string) => {
    setEditing({ field: 'weight', text });
    const kg = parseWeight(text, unit);
    onChange(exerciseKey, set.key, { weightKg: kg === null ? null : Math.min(kg, WORKOUT_LIMITS.maxWeightKg) });
  };

  const changeAmount = (text: string) => {
    const digits = text.replace(/[^0-9]/g, '');
    setEditing({ field: 'amount', text: digits });
    // A typed 0 stays 0, so it's refused on tick instead of being replaced by the greyed-out value.
    const value = digits ? Math.min(parseInt(digits, 10), amountMax) : null;
    onChange(exerciseKey, set.key, { [amountKey]: value });
  };

  const complete = () => {
    const amount = set[amountKey] ?? ghost[amountKey] ?? null;
    if (!amount) {
      haptic.error();
      amountRef.current?.focus();
      return;
    }
    Keyboard.dismiss();
    // Only the field this exercise logs, so a set is never both reps and a duration.
    onComplete(exerciseKey, set.key, { [amountKey]: ghost[amountKey], weightKg: usesWeight ? ghost.weightKg : null });
  };

  const toggleDone = () => {
    if (set.done) {
      haptic.tap();
      onUncomplete(exerciseKey, set.key);
    } else {
      complete();
    }
  };

  // Weight → reps → tick, from the keyboard's Next / Done.
  const advance = (from: Field) => {
    if (from === 'weight') amountRef.current?.focus();
    else complete();
  };

  // ± on the keyboard bar nudges its field, starting from the greyed-out value.
  const step = (field: Field, direction: 1 | -1) => {
    haptic.tap();
    if (field === 'weight') {
      const currentKg = set.weightKg ?? ghost.weightKg ?? 0;
      const current = Number(formatWeight(currentKg, unit));
      const next = Math.max(0, current + direction * WEIGHT_STEP[unit]);
      changeWeight(String(Math.round(next * 100) / 100));
    } else {
      const current = set[amountKey] ?? ghost[amountKey] ?? 0;
      changeAmount(String(Math.max(0, current + direction * amountStep)));
    }
  };

  const handleAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'remove') onRemove(exerciseKey, set.key);
  };

  // One bar per input, rendered right after it. Fabric attaches a bar only to the first input in the window with
  // its nativeID, and a recycled input keeps the bar it last had, so a bar shared by both inputs left the reps field
  // showing another set's bar, whose Done set ticked that set (BUG-0187).
  const keyboardBar = (field: Field) =>
    Platform.OS === 'ios' ? (
      <SetKeyboardBar
        nativeID={accessoryId(field)}
        submitLabel={field === 'weight' ? 'Next' : 'Done set'}
        onStep={(direction) => step(field, direction)}
        onSubmit={() => advance(field)}
        styles={styles}
        theme={theme}
      />
    ) : null;

  const inputProps = (field: Field) => ({
    onFocus: () => setFocused(field),
    onBlur: () => {
      setFocused(null);
      setEditing(null);
      onEditEnd(exerciseKey, set.key);
    },
    inputAccessoryViewID: Platform.OS === 'ios' ? accessoryId(field) : undefined,
    selectTextOnFocus: true,
    placeholderTextColor: C.textMuted,
    maxFontSizeMultiplier: SET_INPUT_MAX_FONT_SCALE,
  });

  return (
    <ReanimatedSwipeable
      friction={2}
      rightThreshold={DELETE_ACTION_WIDTH / 2}
      renderRightActions={() => (
        <PressableScale
          onPress={() => onRemove(exerciseKey, set.key)}
          style={[styles.deleteAction, { backgroundColor: C.error }]}
          accessibilityRole="button"
          accessibilityLabel={`Delete set ${index + 1}`}
        >
          <Icon name="trash-outline" size={20} color={theme.onPrimary} />
        </PressableScale>
      )}
    >
      <View style={[styles.row, set.done && { backgroundColor: theme.primaryMuted }]}>
        <View
          style={styles.setNumber}
          accessible
          accessibilityLabel={`Set ${index + 1}${lastTime ? `, last time ${formatLoggedSet(lastTime, unit)}` : ''}${set.done ? ', done' : ''}`}
          accessibilityActions={[{ name: 'remove', label: 'Remove set' }]}
          onAccessibilityAction={handleAction}
        >
          <Text
            style={[styles.setNumberText, set.done && { color: theme.accentText }]}
            numberOfLines={1}
            maxFontSizeMultiplier={SET_NUMBER_MAX_FONT_SCALE}
          >
            {index + 1}
          </Text>
        </View>

        <Text
          style={styles.last}
          numberOfLines={1}
          // Like the kg and reps fields, the last-time value grows less, so "45 × 8" fits its column.
          maxFontSizeMultiplier={SET_INPUT_MAX_FONT_SCALE}
          importantForAccessibility="no"
          accessibilityElementsHidden
        >
          {formatLoggedSet(lastTime, unit)}
        </Text>

        {usesWeight ? (
          <TextInput
            value={weightText}
            onChangeText={changeWeight}
            placeholder={ghostWeight}
            keyboardType="decimal-pad"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => advance('weight')}
            style={[styles.input, focused === 'weight' && { borderColor: theme.primary }]}
            accessibilityLabel={`Set ${index + 1} weight in ${unit === 'kg' ? 'kilograms' : 'pounds'}`}
            accessibilityHint={ghost.weightKg != null ? `Leave empty to use ${ghostWeight}` : undefined}
            maxLength={6}
            {...inputProps('weight')}
          />
        ) : null}
        {usesWeight ? keyboardBar('weight') : null}

        <TextInput
          ref={amountRef}
          value={amountText}
          onChangeText={changeAmount}
          placeholder={ghostAmount}
          keyboardType="number-pad"
          returnKeyType="done"
          onSubmitEditing={() => advance('amount')}
          style={[styles.input, focused === 'amount' && { borderColor: theme.primary }]}
          accessibilityLabel={`Set ${index + 1} ${amountUnit}`}
          accessibilityHint={ghost[amountKey] ? `Leave empty to use ${ghostAmount}` : undefined}
          maxLength={5}
          {...inputProps('amount')}
        />
        {keyboardBar('amount')}

        <PressableScale
          onPress={toggleDone}
          style={[
            styles.tick,
            set.done ? { backgroundColor: theme.primary, borderColor: theme.primary } : { borderColor: C.border },
          ]}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: set.done }}
          accessibilityLabel={`Set ${index + 1} done`}
        >
          {set.done ? (
            <Animated.View entering={ZoomIn.springify().damping(14)}>
              <Icon name="checkmark" size={24} color={theme.onPrimary} />
            </Animated.View>
          ) : (
            <Icon name="checkmark" size={24} color={C.textMuted} />
          )}
        </PressableScale>
      </View>

    </ReanimatedSwipeable>
  );
});

interface SetKeyboardBarProps {
  nativeID: string;
  submitLabel: string;
  onStep: (direction: 1 | -1) => void;
  onSubmit: () => void;
  styles: ReturnType<typeof makeStyles>;
  theme: GymTheme;
}

/** The bar above the number pad for one input: ± and Next (weight) or Done set (reps or seconds). */
function SetKeyboardBar({ nativeID, submitLabel, onStep, onSubmit, styles, theme }: SetKeyboardBarProps) {
  const C = theme.colors;
  return (
    <InputAccessoryView nativeID={nativeID}>
      <View style={styles.accessory}>
        <PressableScale onPress={() => onStep(-1)} style={styles.accessoryStep} accessibilityRole="button" accessibilityLabel="Decrease">
          <Icon name="remove" size={24} color={C.text} />
        </PressableScale>
        <PressableScale onPress={() => onStep(1)} style={styles.accessoryStep} accessibilityRole="button" accessibilityLabel="Increase">
          <Icon name="add" size={24} color={C.text} />
        </PressableScale>
        <View style={styles.flex} />
        <PressableScale
          onPress={onSubmit}
          style={[styles.accessoryNext, { backgroundColor: theme.primary }]}
          accessibilityRole="button"
        >
          <Text style={[styles.accessoryNextText, { color: theme.onPrimary }]}>{submitLabel}</Text>
        </PressableScale>
      </View>
    </InputAccessoryView>
  );
}

/** Column widths shared with the card's header row so the labels line up with the inputs. */
export const SET_COLUMNS = { number: 32, input: 68, tick: 44 } as const;

const stylesByTheme = new WeakMap<GymTheme, ReturnType<typeof makeStyles>>();
/** One stylesheet per theme, shared by every row. */
function stylesFor(theme: GymTheme) {
  let styles = stylesByTheme.get(theme);
  if (!styles) {
    styles = makeStyles(theme);
    stylesByTheme.set(theme, styles);
  }
  return styles;
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    flex: { flex: 1 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingVertical: SPACING.xs + 2,
      paddingHorizontal: SPACING.sm,
      borderRadius: RADIUS.lg,
      backgroundColor: C.surface,
    },
    // minHeight, so a set number at the large text sizes isn't clipped top and bottom.
    setNumber: { width: SET_COLUMNS.number, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    setNumberText: { fontSize: 15, color: C.textSecondary, ...FONT.bold, fontVariant: ['tabular-nums'] },
    last: { flex: 1, fontSize: 13, color: C.textMuted, ...FONT.medium, fontVariant: ['tabular-nums'] },
    input: {
      width: SET_COLUMNS.input,
      height: 44,
      borderRadius: RADIUS.control,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.background,
      textAlign: 'center',
      fontSize: 17,
      color: C.text,
      ...FONT.semibold,
      fontVariant: ['tabular-nums'],
    },
    tick: {
      width: SET_COLUMNS.tick,
      height: 44,
      borderRadius: RADIUS.lg,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deleteAction: {
      width: DELETE_ACTION_WIDTH,
      marginLeft: SPACING.sm,
      borderRadius: RADIUS.lg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accessory: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.xs,
      backgroundColor: C.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: C.border,
    },
    accessoryStep: {
      width: 52,
      minHeight: 40,
      borderRadius: RADIUS.control,
      backgroundColor: C.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accessoryNext: {
      minHeight: 40,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.xs,
      borderRadius: RADIUS.control,
      justifyContent: 'center',
    },
    accessoryNextText: { fontSize: 15, ...FONT.semibold },
  });
}
