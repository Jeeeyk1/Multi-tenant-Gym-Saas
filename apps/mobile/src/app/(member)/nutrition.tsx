import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text } from '../../components/Text';
import { useTheme } from '../../context/ThemeContext';
import { useDailyNutrition } from '../../hooks/fitness-plan';
import { useFoodLogs } from '../../hooks/nutrition';
import { useIsLargeText } from '../../hooks/large-text';
import { TodayCard } from '../../components/dashboard/TodayCard';
import { SetupPlanCard } from '../../components/dashboard/SetupPlanCard';
import { Notice, TextButton } from '../../components/onboarding/controls';
import { AddMealSheet } from '../../components/nutrition/AddMealSheet';
import { MealIdeaSheet } from '../../components/nutrition/MealIdeaSheet';
import { EditMealSheet } from '../../components/nutrition/EditMealSheet';
import { ChangeTargetsSheet } from '../../components/nutrition/ChangeTargetsSheet';
import { MembershipReadOnlyNote } from '../../components/membership/MembershipReadOnlyNote';
import { FOOD_LOG_EDIT_WINDOW_DAYS } from '../../constants/nutrition-limits';
import type { FoodLog } from '../../types';
import { formatApiError } from '../../lib/format-error';
import { dayLabel, isIsoDate, shiftDate } from '../../lib/calendar-dates';
import { useReduceMotion } from '../../components/onboarding/use-reduce-motion';
import { Icon, ScreenHeader } from '../../components/ui';

/** A short confirmation that slides in after logging, then fades away. */
function useToast() {
  const reduceMotion = useReduceMotion();
  const [message, setMessage] = useState<string | null>(null);
  const anim = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function show(text: string) {
    if (timer.current) clearTimeout(timer.current);
    setMessage(text);
    // accessibilityLiveRegion only works on Android; announce for VoiceOver too.
    AccessibilityInfo.announceForAccessibility(text);
    anim.setValue(reduceMotion ? 1 : 0);
    if (!reduceMotion) Animated.spring(anim, { toValue: 1, friction: 7, tension: 110, useNativeDriver: true }).start();
    timer.current = setTimeout(() => {
      // Only clear if the fade finished; a new toast during the fade interrupts it.
      Animated.timing(anim, { toValue: 0, duration: 250, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setMessage(null);
      });
    }, 3200);
  }

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { message, anim, show };
}

export default function NutritionScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const C = theme.colors;
  const largeText = useIsLargeText();

  // Home's "Log a meal" opens this screen with ?add=1 to go straight to the add sheet; the calendar opens it on a
  // day with ?date=YYYY-MM-DD.
  // Anything in ?date that isn't a real YYYY-MM-DD means today. `from=calendar` when the calendar opened this screen.
  const params = useLocalSearchParams<{ add?: string; date?: string; from?: string }>();
  const requestedDate = isIsoDate(params.date) ? params.date : undefined;
  // `undefined` = today in the gym's timezone; the API tells us which date that is.
  const [pickedDate, setDate] = useState<string | undefined>(requestedDate);
  // The calendar can come back to this screen with a new ?date (instead of stacking another one).
  const [lastDateParam, setLastDateParam] = useState(params.date);
  if (params.date !== lastDateParam) {
    setLastDateParam(params.date);
    setDate(requestedDate);
  }
  const todayQ = useDailyNutrition();
  const todayDate = todayQ.data?.date;
  // Today's targets come from the member's plan. An earlier day can have none because it's from before the plan, so
  // only today says whether there's a plan to set up. Undefined until today is loaded.
  const hasPlan = todayQ.data ? todayQ.data.targets !== null : undefined;
  // Today or a future day is shown as today (the same query as todayDate, so no second request).
  const date = pickedDate && todayDate && pickedDate >= todayDate ? undefined : pickedDate;
  const dailyQ = useDailyNutrition(date);
  const shownDate = date ?? dailyQ.data?.date;
  const isToday = shownDate !== undefined && shownDate === todayDate;
  // UX only: the API enforces the window. Older days can still be viewed, read-only. False until both dates are
  // known, so nothing editable shows before the screen knows which day it is. ISO dates compare as strings.
  const canEdit =
    shownDate !== undefined &&
    todayDate !== undefined &&
    shownDate >= shiftDate(todayDate, -FOOD_LOG_EDIT_WINDOW_DAYS);
  const shownLabel = shownDate && todayDate ? dayLabel(shownDate, todayDate) : undefined;
  // For use mid-sentence: "Add a meal to yesterday", "Meal added to Mon, Nov 30."
  const inlineLabel = shownLabel === 'Yesterday' ? 'yesterday' : shownLabel;

  const logsQ = useFoodLogs(shownDate);
  const [sheet, setSheet] = useState<'add' | 'idea' | 'targets' | null>(params.add ? 'add' : null);
  const [editing, setEditing] = useState<FoodLog | null>(null);
  const toast = useToast();
  const remaining = dailyQ.data?.remaining ?? null;
  // The API won't suggest a meal under its minimum, so at or over target the idea would only push the day further over.
  const targetReached = remaining !== null && remaining.kcal <= 0;
  const addTitle = isToday ? 'Log a meal' : `Add a meal to ${inlineLabel}`;
  // Pull to refresh: meals logged on another device or the web show without waiting for the cache to go stale.
  const [refreshing, setRefreshing] = useState(false);
  async function refresh() {
    setRefreshing(true);
    await Promise.allSettled([todayQ.refetch(), dailyQ.refetch(), logsQ.refetch()]);
    setRefreshing(false);
  }

  return (
    <View style={[styles.root, { backgroundColor: C.background }]}>
        <ScreenHeader
          title="Nutrition"
          onBack={() => router.back()}
          right={
            <Pressable
              // Opened from the calendar: go back to it rather than stacking another calendar.
              onPress={() =>
                params.from === 'calendar'
                  ? router.back()
                  : router.push({ pathname: '/(member)/calendar', params: { tab: 'nutrition', from: 'nutrition' } })
              }
              style={styles.headerAction}
              accessibilityRole="button"
              accessibilityLabel="Progress calendar"
            >
              <Icon name="calendar-outline" size={24} color={C.text} />
            </Pressable>
          }
        />

        {shownDate && todayDate && (
          <View style={styles.dateRow}>
            <Pressable
              onPress={() => setDate(shiftDate(shownDate, -1))}
              accessibilityRole="button"
              accessibilityLabel="Previous day"
              hitSlop={10}
            >
              <Icon name="chevron-back-circle-outline" size={24} color={C.textSecondary} />
            </Pressable>
            <Text variant="bodyMed" style={{ color: C.text, minWidth: 120, textAlign: 'center' }}>
              {dayLabel(shownDate, todayDate)}
            </Text>
            <Pressable
              onPress={() => setDate(shiftDate(shownDate, 1) === todayDate ? undefined : shiftDate(shownDate, 1))}
              disabled={isToday}
              accessibilityRole="button"
              accessibilityLabel="Next day"
              hitSlop={10}
            >
              <Icon name="chevron-forward-circle-outline" size={24} color={isToday ? C.border : C.textSecondary} />
            </Pressable>
          </View>
        )}

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.accentText} />}
        >
          <MembershipReadOnlyNote what="Logging meals is" testID="membership-read-only-note-nutrition" style={styles.readOnlyNote} />

          {dailyQ.isError && !dailyQ.data && (
            <View style={styles.gap}>
              <Notice tone="error">{formatApiError(dailyQ.error, 'Could not load this day.')}</Notice>
              <TextButton label="Try again" onPress={() => dailyQ.refetch()} />
            </View>
          )}

          {dailyQ.data?.targets ? (
            <TodayCard
              data={dailyQ.data}
              title={shownDate && todayDate ? dayLabel(shownDate, todayDate) : 'Today'}
              // Earlier days keep the targets of the plan active then, so only today's can be changed.
              action={isToday ? <TextButton label="Change targets" onPress={() => setSheet('targets')} /> : undefined}
            />
          ) : dailyQ.data && hasPlan === false ? (
            <SetupPlanCard
              title="Set up your plan"
              subtitle="Get daily calorie and protein targets to track against."
              onPress={() => router.push('/onboarding')}
            />
          ) : dailyQ.data && hasPlan ? (
            <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.border, alignItems: 'center' }]}>
              <Text variant="label" style={{ color: C.textSecondary }}>
                No plan on this day, so there are no targets.
              </Text>
            </View>
          ) : null}

          {/* Log a meal: today, or an earlier day within the edit window. Meal idea is today only (it fills what's left). */}
          {canEdit && shownLabel && (
            <View style={[styles.actions, largeText && styles.actionsStacked]}>
              <Pressable
                onPress={() => setSheet('add')}
                accessibilityRole="button"
                accessibilityLabel={`${addTitle}. Snap, describe or re-log`}
                style={({ pressed }) => [
                  styles.actionMain,
                  largeText && styles.actionMainStacked,
                  { backgroundColor: theme.primary },
                  pressed && { opacity: 0.9 },
                ]}
              >
                <Icon name="add-circle" size={24} color={theme.onPrimary} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyMed" style={{ color: theme.onPrimary, fontFamily: 'Inter_600SemiBold' }}>
                    {addTitle}
                  </Text>
                  <Text variant="caption" style={{ color: theme.onPrimary, opacity: 0.85 }}>
                    Snap, describe or re-log
                  </Text>
                </View>
              </Pressable>
              {isToday && remaining && (
                <Pressable
                  onPress={() => setSheet('idea')}
                  disabled={targetReached}
                  accessibilityRole="button"
                  accessibilityLabel={targetReached ? "Meal idea. You've reached today's target" : 'Meal idea'}
                  accessibilityState={{ disabled: targetReached }}
                  style={({ pressed }) => [
                    styles.actionSide,
                    largeText && styles.actionSideStacked,
                    { backgroundColor: C.surface, borderColor: theme.primary },
                    targetReached && { opacity: 0.45 },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Icon name="sparkles-outline" size={24} color={theme.accentText} />
                  <Text variant="label" style={{ color: theme.accentText, fontFamily: 'Inter_600SemiBold' }}>
                    Meal idea
                  </Text>
                  {targetReached && (
                    <Text variant="caption" style={{ color: C.textSecondary, textAlign: 'center' }}>
                      Target reached
                    </Text>
                  )}
                </Pressable>
              )}
            </View>
          )}

          {shownLabel && !canEdit && (
            <View style={styles.gap}>
              <Notice tone="info">{`Meals older than ${FOOD_LOG_EDIT_WINDOW_DAYS} days can't be added or changed.`}</Notice>
            </View>
          )}

          {/* The day's log */}
          <Text variant="label" style={[styles.sectionLabel, { color: C.textSecondary }]}>
            MEALS
          </Text>
          {logsQ.isError ? (
            <View style={styles.gap}>
              <Notice tone="error">{formatApiError(logsQ.error, 'Could not load meals.')}</Notice>
              <TextButton label="Try again" onPress={() => logsQ.refetch()} />
            </View>
          ) : (logsQ.data ?? []).length === 0 ? (
            <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.border, alignItems: 'center' }]}>
              <Text variant="label" style={{ color: C.textSecondary }}>
                {isToday ? 'Nothing logged yet today.' : 'Nothing logged this day.'}
              </Text>
            </View>
          ) : (
            <View style={[styles.list, { backgroundColor: C.surface, borderColor: C.border }]}>
              {logsQ.data!.map((log, i) => {
                const time = new Date(log.loggedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
                const protein = log.proteinG !== null ? Math.round(Number(log.proteinG)) : null;
                const calories =
                  log.calories === null
                    ? 'calories not logged'
                    : `${log.calories.toLocaleString()} ${log.calories === 1 ? 'calorie' : 'calories'}`;
                return (
                  <Pressable
                    key={log.id}
                    onPress={() => setEditing(log)}
                    disabled={!canEdit}
                    accessibilityRole={canEdit ? 'button' : undefined}
                    accessibilityLabel={
                      [log.description, time, protein !== null ? `protein ${protein} ${protein === 1 ? 'gram' : 'grams'}` : null, calories]
                        .filter(Boolean)
                        .join(', ')
                    }
                    accessibilityHint={canEdit ? 'Edit or delete this meal' : undefined}
                    style={({ pressed }) => [
                      styles.logRow,
                      i > 0 && { borderTopWidth: 1, borderTopColor: C.border },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="bodyMed" style={{ color: C.text }} numberOfLines={2} expandAtLargeText>
                        {log.description}
                      </Text>
                      <Text variant="caption" style={{ color: C.textMuted }}>
                        {time}
                        {protein !== null ? ` · P ${protein} g` : ''}
                      </Text>
                    </View>
                    <Text variant="bodyMed" style={{ color: C.text }}>
                      {log.calories?.toLocaleString() ?? '—'} kcal
                    </Text>
                    {canEdit && <Icon name="chevron-forward" size={16} color={C.textMuted} />}
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      {toast.message && (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[
            styles.toast,
            {
              backgroundColor: theme.primary,
              opacity: toast.anim,
              transform: [{ translateY: toast.anim.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
            },
          ]}
        >
          <Icon name="checkmark-circle" size={20} color={theme.onPrimary} />
          <Text variant="bodyMed" style={{ color: theme.onPrimary, flex: 1 }}>
            {toast.message}
          </Text>
        </Animated.View>
      )}

      <AddMealSheet
        visible={sheet === 'add'}
        // No date until today is known (Home's "Log a meal" can open the sheet first); only today is reachable then.
        date={isToday || !todayDate ? undefined : shownDate}
        dayLabel={inlineLabel}
        kcalLeftToday={isToday ? (remaining?.kcal ?? null) : null}
        onClose={() => setSheet(null)}
        onLogged={toast.show}
      />
      <ChangeTargetsSheet visible={sheet === 'targets'} onClose={() => setSheet(null)} onSaved={toast.show} />
      <EditMealSheet log={editing} onClose={() => setEditing(null)} onDone={toast.show} />
      {remaining && (
        <MealIdeaSheet
          visible={sheet === 'idea'}
          remaining={{ kcal: remaining.kcal, proteinG: remaining.proteinG }}
          onClose={() => setSheet(null)}
          onLogged={toast.show}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, paddingBottom: 8 },
  content: { padding: 16, paddingBottom: 40 },
  readOnlyNote: { marginBottom: 16 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12, marginBottom: 16 },
  gap: { gap: 8 },
  actions: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  actionMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14 },
  // At the accessibility sizes Log a meal and Meal idea stack, since a 104 pt column breaks "Meal idea" mid-word.
  actionsStacked: { flexDirection: 'column' },
  actionMainStacked: { flex: 0 },
  actionSideStacked: { width: 'auto', paddingVertical: 14 },
  actionSide: { width: 104, borderWidth: 1.5, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4 },
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  sectionLabel: { marginBottom: 8, letterSpacing: 0.8 },
  list: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
});
