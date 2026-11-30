import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { ROUTINE_LIMITS } from '../../constants/routine-limits';
import { SPACING } from '../../constants/theme';
import { haptic } from '../../lib/haptics';
import { Text } from '../Text';
import { Button, Sheet } from '../ui';
import { RestEditor } from './RestEditor';
import { Stepper } from './Stepper';
import type { RoutineDraftItem } from './routine-draft';

interface RoutineExerciseSettingsSheetProps {
  /** The exercise being edited; null closes the sheet. */
  item: RoutineDraftItem | null;
  onClose: () => void;
  onChangeRest: (key: string, restSeconds: number) => void;
  onChangeTargetSets: (key: string, targetSets: number | null) => void;
}

/** Rest time and optional target sets for one exercise in the builder. */
export function RoutineExerciseSettingsSheet({ item, onClose, onChangeRest, onChangeTargetSets }: RoutineExerciseSettingsSheetProps) {
  const { theme } = useTheme();
  const C = theme.colors;

  const rest = item?.restSeconds ?? ROUTINE_LIMITS.defaultRestSeconds;
  const sets = item?.targetSets ?? null;

  // Below one set means "no target"; the API takes 1–20 or nothing.
  const setSets = (next: number | null) => {
    if (!item) return;
    haptic.tap();
    onChangeTargetSets(item.key, next !== null && next < 1 ? null : next);
  };

  return (
    <Sheet visible={item !== null} onClose={onClose} title={item?.exercise?.name}>
      <RestEditor restSeconds={rest} onChange={(seconds) => item && onChangeRest(item.key, seconds)} />

      <View style={styles.section}>
        <Text variant="label" style={{ color: C.textMuted }}>
          Target sets (optional)
        </Text>
        <Stepper
          label="Target sets"
          value={sets === null ? 'No target' : `${sets} ${sets === 1 ? 'set' : 'sets'}`}
          spokenValue={sets === null ? 'No target' : `${sets}`}
          canDecrement={sets !== null}
          canIncrement={sets === null || sets < ROUTINE_LIMITS.maxTargetSets}
          onDecrement={() => setSets(sets === null ? null : sets - 1)}
          onIncrement={() => setSets(sets === null ? 1 : sets + 1)}
        />
      </View>

      <Button label="Done" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.sm },
});
