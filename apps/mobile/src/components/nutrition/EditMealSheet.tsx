import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { TextInput } from '../TextInput';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../../context/ThemeContext';
import { useDeleteFoodLog, useUpdateFoodLog, type MealInput } from '../../hooks/nutrition';
import { caloriesLimitError, foodLogErrorMessage, isFoodLogGone, macroLimitError } from '../../lib/food-log-errors';
import { toNumber } from '../../lib/units';
import { Button } from '../ui';
import { NumberField, Notice, PrimaryButton } from '../onboarding/controls';
import { NutritionSheet } from './NutritionSheet';
import { MembershipReadOnlyNote } from '../membership/MembershipReadOnlyNote';
import type { FoodLog } from '../../types';

const DESCRIPTION_MAX_LENGTH = 500;

interface EditMealSheetProps {
  /** The meal to edit; null closes the sheet. */
  log: FoodLog | null;
  onClose: () => void;
  /** Called after a save or delete (or when the meal turned out to be gone) with a short message to show. */
  onDone: (message: string) => void;
}

/** Change a logged meal's description and numbers, or delete it. The day it belongs to can't change. */
export function EditMealSheet({ log, onClose, onDone }: EditMealSheetProps) {
  return (
    <NutritionSheet visible={log !== null} title="Edit meal" onClose={onClose}>
      <MembershipReadOnlyNote what="Changing meals is" testID="membership-read-only-note-edit-meal" style={styles.readOnlyNote} />
      {/* Keyed so each meal opens with its own values. */}
      {log ? <EditMealForm key={log.id} log={log} onClose={onClose} onDone={onDone} /> : null}
    </NutritionSheet>
  );
}

function asText(value: number | string | null): string {
  return value === null ? '' : String(value);
}

/**
 * A number that had a value can't be cleared, since the API can't unset it: the member is asked for one instead of
 * the old value being kept without a word.
 */
function numberError(text: string, before: number | string | null, limitError: (n: number | null) => string | null) {
  const value = toNumber(text);
  if (value === null && toNumber(before) !== null) return 'Enter a number (0 is fine).';
  return limitError(value);
}

function EditMealForm({ log, onClose, onDone }: { log: FoodLog } & Omit<EditMealSheetProps, 'log'>) {
  const { theme } = useTheme();
  const C = theme.colors;
  const update = useUpdateFoodLog();
  const remove = useDeleteFoodLog();
  const [description, setDescription] = useState(log.description);
  const [kcal, setKcal] = useState(asText(log.calories));
  const [protein, setProtein] = useState(asText(log.proteinG));
  const [carbs, setCarbs] = useState(asText(log.carbsG));
  const [fat, setFat] = useState(asText(log.fatG));
  const [error, setError] = useState<string | null>(null);
  const busy = update.isPending || remove.isPending;

  const kcalError = numberError(kcal, log.calories, caloriesLimitError);
  const proteinError = numberError(protein, log.proteinG, macroLimitError);
  const carbsError = numberError(carbs, log.carbsG, macroLimitError);
  const fatError = numberError(fat, log.fatG, macroLimitError);
  const invalid = !description.trim() || Boolean(kcalError || proteinError || carbsError || fatError);

  const failed = (err: unknown, fallback: string) => {
    if (isFoodLogGone(err)) {
      onDone(foodLogErrorMessage(err, fallback));
      onClose();
      return;
    }
    setError(foodLogErrorMessage(err, fallback));
  };

  // Only fields that changed are sent (undefined ones are dropped from the request). An empty number here is one that
  // never had a value, since a cleared one blocks saving.
  const changed = (text: string, before: number | string | null) => {
    const value = toNumber(text);
    return value !== null && value !== toNumber(before) ? value : undefined;
  };
  const changes = (): Partial<MealInput> => ({
    description: description.trim() !== log.description ? description.trim() : undefined,
    calories: changed(kcal, log.calories),
    proteinG: changed(protein, log.proteinG),
    carbsG: changed(carbs, log.carbsG),
    fatG: changed(fat, log.fatG),
  });

  const save = async () => {
    setError(null);
    const data = changes();
    if (Object.values(data).every((v) => v === undefined)) {
      onClose();
      return;
    }
    try {
      await update.mutateAsync({ logId: log.id, data });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onDone('Meal updated.');
      onClose();
    } catch (err) {
      failed(err, 'Could not save your changes.');
    }
  };

  const confirmDelete = () =>
    Alert.alert('Delete this meal?', `${log.description} will be removed from this day.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setError(null);
          try {
            await remove.mutateAsync(log.id);
            onDone('Meal deleted.');
            onClose();
          } catch (err) {
            failed(err, 'Could not delete this meal.');
          }
        },
      },
    ]);

  return (
    <View style={styles.gap}>
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder="What was it?"
        placeholderTextColor={C.textMuted}
        maxLength={DESCRIPTION_MAX_LENGTH}
        multiline
        style={[styles.input, { color: C.text, borderColor: C.border, backgroundColor: C.surface }]}
        accessibilityLabel="Meal description"
      />
      <View style={styles.row}>
        <NumberField label="Calories" value={kcal} onChange={setKcal} suffix="kcal" error={kcalError} />
        <NumberField label="Protein" value={protein} onChange={setProtein} suffix="g" decimal error={proteinError} />
      </View>
      <View style={styles.row}>
        <NumberField label="Carbs" value={carbs} onChange={setCarbs} suffix="g" decimal error={carbsError} />
        <NumberField label="Fat" value={fat} onChange={setFat} suffix="g" decimal error={fatError} />
      </View>
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton label="Save changes" loading={update.isPending} disabled={invalid || busy} onPress={save} />
      <Button
        label="Delete meal"
        variant="danger"
        icon="trash-outline"
        size="compact"
        status={remove.isPending ? 'loading' : 'idle'}
        disabled={busy}
        onPress={confirmDelete}
        style={styles.delete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  readOnlyNote: { marginBottom: 12 },
  row: { flexDirection: 'row', gap: 10 },
  input: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, minHeight: 64, textAlignVertical: 'top' },
  delete: { alignSelf: 'center', marginTop: 4 },
});
