import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Text } from '../Text';
import { useTheme } from '../../context/ThemeContext';
import { FitnessDirection, UnitSystem } from '../../constants/enums';
import { useCurrentFitnessPlan, useFitnessPlanOptions, useSaveFitnessPlan } from '../../hooks/fitness-plan';
import { useMyProfile } from '../../hooks/members';
import { formatApiError } from '../../lib/format-error';
import { Notice, PrimaryButton, TextButton } from '../onboarding/controls';
import { PaceCards } from '../onboarding/PaceCards';
import { NutritionSheet } from './NutritionSheet';

function targetsLine(kcal: number, proteinG: number): string {
  return `${kcal.toLocaleString()} kcal and ${proteinG} g protein a day`;
}

/**
 * Change the daily targets by choosing a pace again, the same choice as onboarding. The API recalculates from the
 * latest fitness profile and saves a new plan, so the targets also catch up with profile edits.
 */
export function ChangeTargetsSheet({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { theme } = useTheme();
  const C = theme.colors;
  const options = useFitnessPlanOptions(visible);
  const currentPlan = useCurrentFitnessPlan().data ?? null;
  const unit = useMyProfile().data?.unitSystem === UnitSystem.IMPERIAL ? 'lb' : 'kg';
  const savePlan = useSaveFitnessPlan();
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setPicked(null);
    setError(null);
    onClose();
  }

  // Options cached from an earlier opening may predate a profile edit, so wait for the recalculation.
  const data = options.data && !options.isFetching && !options.isError ? options.data : null;
  const maintain = data?.direction === FitnessDirection.MAINTAIN;
  // Start on the member's current pace while it's still allowed, otherwise the recommended one.
  const currentPace = data?.options.find((o) => o.pace === currentPlan?.goalPace && o.available)?.pace;
  const selected = picked ?? currentPace ?? data?.recommendedPace ?? null;
  const selectedTargets = maintain ? data?.maintenance : data?.options.find((o) => o.pace === selected)?.targets;

  async function save() {
    setError(null);
    try {
      const plan = await savePlan.mutateAsync(maintain ? undefined : (selected ?? undefined));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSaved(`Targets updated · ${plan.targetKcal.toLocaleString()} kcal a day`);
      close();
    } catch (err) {
      setError(formatApiError(err, 'Could not save your targets. Please try again.'));
    }
  }

  let body: React.ReactNode;
  if (!data) {
    body =
      options.isError && !options.isFetching ? (
        <View style={styles.gap}>
          <Notice tone="error">{formatApiError(options.error, 'Could not calculate your targets.')}</Notice>
          <Text variant="label" style={{ color: C.textSecondary }}>
            If your details have changed, update your fitness profile on Me first.
          </Text>
          <TextButton label="Try again" onPress={() => options.refetch()} />
        </View>
      ) : (
        <Text variant="bodyMed" style={[styles.calculating, { color: C.textSecondary }]}>
          Calculating your targets…
        </Text>
      );
  } else {
    const noSafePace = !maintain && !data.recommendedPace;
    body = (
      <View style={styles.gap}>
        <Text variant="label" style={{ color: C.textSecondary }}>
          {currentPlan ? `Now: ${targetsLine(currentPlan.targetKcal, currentPlan.proteinG)}. ` : ''}
          Targets come from your fitness profile.{maintain ? '' : ' Pick a pace to change them.'}
        </Text>
        {data.adviseProfessional && (
          <Notice tone="warning">Please check this plan with a doctor or health professional before you start.</Notice>
        )}
        {maintain ? (
          <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.border }]}>
            <Text variant="caption" style={{ color: C.textSecondary }}>
              MAINTENANCE
            </Text>
            <Text variant="h2" style={{ color: C.text }}>
              {data.maintenance.kcal.toLocaleString()} kcal / day
            </Text>
          </View>
        ) : (
          <PaceCards
            options={data.options}
            selected={selected}
            recommended={data.recommendedPace}
            unit={unit}
            onSelect={setPicked}
          />
        )}
        {noSafePace ? (
          <Notice tone="info">
            Your calories can&apos;t safely go lower. Moving more each day is the way to make progress.
          </Notice>
        ) : (
          <>
            {selectedTargets && (
              <Text variant="bodyMed" style={{ color: C.text }} accessibilityLiveRegion="polite">
                {targetsLine(selectedTargets.kcal, selectedTargets.proteinG)}
              </Text>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            <PrimaryButton
              label="Save targets"
              onPress={save}
              loading={savePlan.isPending}
              disabled={!maintain && !selected}
            />
          </>
        )}
      </View>
    );
  }

  return (
    <NutritionSheet visible={visible} title="Daily targets" onClose={close} closable={!savePlan.isPending}>
      {body}
    </NutritionSheet>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  calculating: { paddingVertical: 24, textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 4 },
});
