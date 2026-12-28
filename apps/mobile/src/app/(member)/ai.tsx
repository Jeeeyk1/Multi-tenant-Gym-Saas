import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { View, StyleSheet, ScrollView, Pressable, ActivityIndicator, Modal, KeyboardAvoidingView, Platform, type ViewStyle } from 'react-native';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { Animated } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { AppLoader } from '../../components/AppLoader';
import { useAuth } from '../../context/AuthContext';
import { useMyMember, useMyProfile } from '../../hooks/members';
import { AiGeneratingLoader } from '../../components/AiGeneratingLoader';
import { HealthDataOffNote } from '../../components/ai/HealthDataOffNote';
import { aiService } from '../../services/ai.service';
import { useIdempotencyKey } from '../../lib/idempotency';
import { memberAiErrorMessage } from '../../lib/member-ai-errors';
import {
  MEAL_PLAN_MAX_CALORIES,
  MEAL_PLAN_MAX_PROTEIN_G,
  MEAL_PLAN_MIN_CALORIES,
  MEAL_PLAN_MIN_FULL_DAY_CALORIES,
} from '../../constants/nutrition-limits';
import { Button, EmptyState, Icon, type IconName, ScreenHeader, useToast } from '../../components/ui';
import { MemberStatus } from '../../constants/enums';
import { formatPlanReps, spokenRest } from '../../lib/exercise-format';
import { useStartWorkout } from '../../components/workout/useStartWorkout';
import { useIsLargeText } from '../../hooks/large-text';
import { parseWorkoutPlan, todaysPlanDay, useLatestWorkoutPlan, useSetLatestWorkoutPlan } from '../../hooks/ai-workout-plan';
import { MuscleMapClip } from '../../components/workout/MuscleMapClip';
import { ExercisePhotos } from '../../components/workout/ExercisePhotos';
import { SPACING, FONT, RADIUS, SIZE, type ColorPalette } from '../../constants/theme';
import type { MealPlan, MealPlanMode, MealPlanRequest, WorkoutWeekPlan, WorkoutDay, WorkoutExercise, ExerciseInstructions, ExerciseMedia, WorkoutPlanRequest, WorkoutFocus, WorkoutEmphasis } from '../../types';

type Tab = 'workout' | 'nutrition';

const WORKOUT_LOADING_MESSAGES = [
  'Warming up…',
  'Choosing your exercises…',
  'Balancing your week…',
  'Adding form tips…',
  'Almost ready…',
];

const MEAL_LOADING_MESSAGES = [
  'Checking your goals…',
  'Balancing your macros…',
  'Plating your meals…',
  'Almost ready…',
];

export default function AIScreen() {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  const { user } = useAuth();
  const router = useRouter();
  // From the accessibility sizes the Chat label would squeeze the screen title.
  const chatIconOnly = useIsLargeText();
  const [activeTab, setActiveTab] = useState<Tab>('workout');
  const memberQ = useMyMember();
  const memberId = memberQ.data?.id ?? null;
  // The API refuses member AI unless the membership is ACTIVE (MEMBERSHIP_NOT_ACTIVE); say so up front.
  const inactive = memberQ.data !== undefined && memberQ.data.status !== MemberStatus.ACTIVE;

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="AI coach"
        onBack={() => router.back()}
        right={
          inactive ? undefined : (
            <Pressable
              onPress={() => router.push('/(member)/coach')}
              style={[styles.chatLink, chatIconOnly && styles.chatLinkIconOnly, { backgroundColor: theme.primary }]}
              accessibilityRole="button"
              accessibilityLabel="Chat with your coach"
              testID="ai-coach-chat-link"
            >
              <Icon name="chatbubbles-outline" size={20} color={theme.onPrimary} />
              {chatIconOnly ? null : <Text style={[styles.chatLinkText, { color: theme.onPrimary }]}>Chat</Text>}
            </Pressable>
          )
        }
      />

      {inactive ? (
        <EmptyState
          icon="lock-closed-outline"
          title="AI coach is paused"
          message="Your membership has expired, so AI features are paused. Renew it at your gym to use them again."
          action={{ label: 'View membership', onPress: () => router.push('/(member)/membership') }}
        />
      ) : (
        <>
          <View style={styles.tabs}>
            {(['workout', 'nutrition'] as Tab[]).map((t) => (
              <Pressable
                key={t}
                style={[styles.tab, activeTab === t && styles.tabActive, activeTab === t && { borderBottomColor: theme.primary }]}
                onPress={() => setActiveTab(t)}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === t }}
              >
                <Text style={[styles.tabText, activeTab === t && styles.tabTextActive, activeTab === t && { color: theme.accentText }]}>
                  {t === 'workout' ? 'Workout' : 'Meal plan'}
                </Text>
              </Pressable>
            ))}
          </View>

          {activeTab === 'workout' && (
            <WorkoutTab gymId={user?.gymId ?? ''} memberId={memberId} theme={theme} />
          )}
          {activeTab === 'nutrition' && (
            <NutritionTab gymId={user?.gymId ?? ''} memberId={memberId} theme={theme} />
          )}
        </>
      )}
    </View>
  );
}

// ─── Workout Tab ──────────────────────────────────────────────────────────────

const TODAY_NAME = new Date().toLocaleDateString('en-US', { weekday: 'long' });
const MUSCLE_CLIP_HEIGHT = 240;

function WorkoutTab({ gymId, memberId, theme }: TabProps) {
  const toast = useToast();
  const { startAiDay, isPreparing, isReady } = useStartWorkout();
  // At the accessibility sizes the day pills wrap and the exercise cards stack full width, since a 200 pt card
  // breaks exercise names mid-word.
  const largeText = useIsLargeText();
  // Width of the Swap button in a card's top-right corner, so the exercise name wraps before it.
  const [swapWidth, setSwapWidth] = useState(0);
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  const profileQ = useMyProfile();
  const planQ = useLatestWorkoutPlan();
  const setPlan = useSetLatestWorkoutPlan();
  const weekPlan = planQ.data?.plan ?? null;
  const generatedAt = planQ.data?.generatedAt ?? null;
  const initialising = planQ.isLoading;
  // The day the member picked; until then today (or the first day), also after a new plan is generated.
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const selectedDay =
    (pickedDay && weekPlan?.weekPlan.some((d) => d.day === pickedDay) ? pickedDay : null) ??
    (todaysPlanDay(weekPlan)?.day ?? weekPlan?.weekPlan[0]?.day ?? null);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<WorkoutExercise | null>(null);
  const [swapTarget, setSwapTarget] = useState<{ day: string; sectionTitle: string; ex: WorkoutExercise } | null>(null);
  const [swappingKey, setSwappingKey] = useState<string | null>(null);
  const instructionsCache = useRef<Map<string, ExerciseInstructions>>(new Map());
  const mediaCache = useRef<Map<string, ExerciseMedia | null>>(new Map());
  // Retrying a generation or a swap after a timeout isn't charged twice.
  const generateIdem = useIdempotencyKey();
  const swapIdem = useIdempotencyKey();

  const generate = useCallback(
    async (params: WorkoutPlanRequest) => {
      if (!gymId || !memberId) return;
      setShowModal(false);
      setLoading(true);
      try {
        const res = await aiService.getWorkoutSuggestion(gymId, memberId, params, generateIdem.keyFor(params));
        generateIdem.done();
        const plan = parseWorkoutPlan(res.suggestion);
        if (!plan) throw new Error('Could not read the generated plan. Try again.');
        setPickedDay(null);
        setPlan(() => ({ plan, generatedAt: new Date().toISOString() }));
      } catch (err) {
        toast.show(memberAiErrorMessage(err, 'Could not generate a workout plan. Try again.'), { tone: 'error' });
      } finally {
        setLoading(false);
      }
    },
    [gymId, memberId, toast, setPlan, generateIdem],
  );

  const swapExercise = useCallback(
    async (dayName: string, sectionTitle: string, ex: WorkoutExercise, reason?: string) => {
      if (!gymId || !memberId) return;
      const key = `${dayName}|${sectionTitle}|${ex.name}`;
      setSwappingKey(key);
      try {
        const swapBody = {
          day: dayName,
          sectionTitle,
          exerciseName: ex.name,
          reason: reason?.trim() || undefined,
        };
        const res = await aiService.swapWorkoutExercise(gymId, memberId, swapBody, swapIdem.keyFor(swapBody));
        swapIdem.done();
        setPlan((saved) => {
          const plan = saved && replaceExercise(saved.plan, dayName, sectionTitle, ex.name, res.exercise);
          return saved && plan ? { ...saved, plan } : saved;
        });
      } catch (err) {
        toast.show(memberAiErrorMessage(err, 'Could not find an alternative right now. Try again.'), { tone: 'error' });
      } finally {
        setSwappingKey(null);
      }
    },
    [gymId, memberId, toast, setPlan, swapIdem],
  );

  const profile = profileQ.data;
  const defaultDays = profile?.daysPerWeek ?? 3;
  const defaultEmphasis = fitnessGoalToEmphasis(profile?.fitnessGoal);

  const activeDay: WorkoutDay | null =
    weekPlan?.weekPlan?.find((d) => d.day === selectedDay) ?? null;

  const planDate = generatedAt
    ? new Date(generatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : null;

  return (
    <>
      <ScrollView style={styles.tabContent} contentContainerStyle={styles.tabContentInner}>
        {/* Once there is a plan, starting the day is the main action; regenerating replaces the plan and uses AI. */}
        <Button
          label={weekPlan ? 'Regenerate plan' : 'Generate weekly plan'}
          icon="sparkles"
          variant={weekPlan ? 'secondary' : 'primary'}
          status={loading ? 'loading' : 'idle'}
          disabled={initialising || !memberId}
          onPress={() => setShowModal(true)}
        />
        <HealthDataOffNote what="workout plans don't" style={styles.healthNote} testID="workout-health-data-note" />

        {initialising && (
          <View style={{ marginTop: SPACING.md, alignItems: 'center' }}>
            <AppLoader />
          </View>
        )}

        {loading && (
          <AiGeneratingLoader
            icon="barbell"
            title="Building your plan"
            messages={WORKOUT_LOADING_MESSAGES}
          />
        )}

        {weekPlan && !initialising && !loading && (
          <>
            <DayPillRow wrap={largeText} style={styles.dayPillRow} wrapStyle={styles.dayPillWrap}>
              {weekPlan.weekPlan.map((d) => {
                const isActive = d.day === selectedDay;
                const isToday = d.day === TODAY_NAME;
                return (
                  <Pressable
                    key={d.day}
                    style={[
                      styles.dayPill,
                      isActive && { backgroundColor: theme.primary, borderColor: theme.primary },
                    ]}
                    onPress={() => setPickedDay(d.day)}
                    accessibilityRole="tab"
                    accessibilityLabel={isToday ? `${d.day}, today` : d.day}
                    accessibilityState={{ selected: isActive }}
                  >
                    <Text style={[styles.dayPillText, isActive && styles.dayPillTextActive]}>
                      {d.day.slice(0, 3)}
                    </Text>
                    {isToday && <View style={[styles.todayDot, { backgroundColor: isActive ? theme.onPrimary : theme.accentText }]} />}
                  </Pressable>
                );
              })}
            </DayPillRow>

            {/* Active day header */}
            {activeDay && (
              <>
                <View style={[styles.planHeader, { backgroundColor: theme.primary + '18', borderColor: theme.primary + '30' }]}>
                  <View style={styles.planHeaderRow}>
                    <Icon name="barbell-outline" size={20} color={theme.accentText} />
                    <Text style={[styles.planFocus, { color: theme.accentText }]}>{activeDay.focus}</Text>
                  </View>
                  <View style={styles.planMeta}>
                    <View style={styles.planMetaItem}>
                      <Icon name="time-outline" size={16} color={C.textSecondary} />
                      <Text style={styles.planMetaText}>{activeDay.totalDurationMin} min</Text>
                    </View>
                    {planDate && (
                      <View style={styles.planMetaItem}>
                        <Icon name="calendar-outline" size={16} color={C.textSecondary} />
                        <Text style={styles.planMetaText}>Generated {planDate}</Text>
                      </View>
                    )}
                  </View>
                </View>

                <Button
                  label={activeDay.day === TODAY_NAME ? "Start today's workout" : `Start ${activeDay.day}'s workout`}
                  icon="play"
                  status={isPreparing ? 'loading' : 'idle'}
                  disabled={!isReady}
                  onPress={() => startAiDay(activeDay)}
                  style={{ marginBottom: SPACING.md }}
                />

                {/* Exercise sections */}
                {activeDay.sections.map((section) => {
                  const cards = section.exercises.map((ex, i) => {
                    const openDetails = () => setSelectedExercise(ex);
                    const swapKey = `${activeDay.day}|${section.title}|${ex.name}`;
                    // Swap is a sibling of the card's button, not inside it, so VoiceOver and Maestro can reach it.
                    // iOS reads elements top to bottom, then left to right. In the side-by-side carousel Swap sits
                    // in the top-right corner, level with the card's top, so it's read right after its own card
                    // rather than after every card in the row (BUG-0123). Stacked cards keep it in the footer.
                    const swapButton = (
                      <Pressable
                        onLayout={largeText ? undefined : (e) => setSwapWidth(e.nativeEvent.layout.width)}
                        onPress={() => setSwapTarget({ day: activeDay.day, sectionTitle: section.title, ex })}
                        disabled={swappingKey !== null}
                        hitSlop={8}
                        style={largeText ? undefined : styles.swapCorner}
                        accessibilityRole="button"
                        accessibilityLabel={`Swap ${ex.name}`}
                        accessibilityState={{ disabled: swappingKey !== null, busy: swappingKey === swapKey }}
                      >
                        <View style={[styles.swapBtn, { backgroundColor: theme.primary + '15' }]}>
                          {swappingKey === swapKey ? (
                            <ActivityIndicator size="small" color={theme.accentText} />
                          ) : (
                            <>
                              <Icon name="swap-horizontal" size={16} color={theme.accentText} />
                              <Text style={[styles.swapBtnText, { color: theme.accentText }]}>Swap</Text>
                            </>
                          )}
                        </View>
                      </Pressable>
                    );
                    return (
                      <View
                        key={i}
                        style={[
                          styles.exerciseCard,
                          largeText && styles.exerciseCardStacked,
                          { borderColor: theme.primary + '30' },
                        ]}
                      >
                        <Pressable
                          style={styles.exerciseCardBody}
                          onPress={openDetails}
                          accessibilityRole="button"
                          accessibilityLabel={exerciseCardLabel(ex)}
                          accessibilityHint="Shows how to do it"
                        >
                          <Text style={[styles.exerciseName, !largeText && { paddingRight: Math.max(0, swapWidth - SPACING.md) }]}>
                            {ex.name}
                          </Text>
                          <View style={styles.exerciseStats}>
                            {ex.sets != null && (
                              <View style={[styles.statPill, { backgroundColor: theme.primary + '15' }]}>
                                <Text style={[styles.statValue, { color: theme.accentText }]}>{ex.sets}</Text>
                                <Text style={styles.statLabel}>{ex.sets === 1 ? 'set' : 'sets'}</Text>
                              </View>
                            )}
                            {ex.reps != null && (
                              <View style={[styles.statPill, { backgroundColor: theme.primary + '15' }]}>
                                <Text style={[styles.statValue, { color: theme.accentText }]}>{formatPlanReps(ex.reps).value}</Text>
                                {formatPlanReps(ex.reps).unit && (
                                  <Text style={styles.statLabel}>{formatPlanReps(ex.reps).unit}</Text>
                                )}
                              </View>
                            )}
                            {ex.restSec != null && (
                              <View style={styles.statPill}>
                                <Icon name="timer-outline" size={16} color={C.textMuted} />
                                <Text style={[styles.statValue, { color: C.textSecondary }]}>{ex.restSec}s</Text>
                                <Text style={styles.statLabel}>rest</Text>
                              </View>
                            )}
                          </View>
                          {ex.tip && (
                            <View style={styles.tipRow}>
                              <Icon name="information-circle-outline" size={16} color={C.textMuted} />
                              <Text style={styles.tipText}>{ex.tip}</Text>
                            </View>
                          )}
                        </Pressable>
                        <View style={styles.cardFooter}>
                          {/* The card's button already offers this to screen readers. */}
                          <Pressable
                            onPress={openDetails}
                            style={styles.cardTapHint}
                            accessibilityElementsHidden
                            importantForAccessibility="no-hide-descendants"
                          >
                            <Icon name="chevron-forward" size={16} color={C.textMuted} />
                            <Text style={styles.cardTapHintText}>How to do it</Text>
                          </Pressable>
                          {largeText && swapButton}
                        </View>
                        {!largeText && swapButton}
                      </View>
                    );
                  });
                  return (
                    <View key={section.title} style={styles.sectionBlock}>
                      <Text style={styles.sectionTitle}>{section.title}</Text>
                      {largeText ? (
                        <View style={styles.exerciseList}>{cards}</View>
                      ) : (
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          style={styles.exerciseCarousel}
                          contentContainerStyle={styles.exerciseRow}
                        >
                          {cards}
                        </ScrollView>
                      )}
                    </View>
                  );
                })}
              </>
            )}
          </>
        )}

        {/* Empty state */}
        {!weekPlan && !initialising && !loading && (
          <View style={styles.workoutEmpty}>
            <View style={[styles.iconCircle, { backgroundColor: theme.primary + '18' }]}>
              <Icon name="barbell-outline" size={32} color={theme.accentText} />
            </View>
            <Text style={styles.heroTitle}>Weekly workout plan</Text>
            <Text style={styles.heroSub}>
              Generate a full week of personalised sessions based on your goals and how many days you train.
            </Text>
          </View>
        )}
      </ScrollView>

      {/* The sheets sit outside the ScrollView: touches in a Modal still pass through its React ancestors, and this
          ScrollView's default keyboardShouldPersistTaps would take the first tap to close the keyboard. */}
      {/* Exercise detail modal */}
      {selectedExercise && memberId && (
        <ExerciseDetailModal
          exercise={selectedExercise}
          gymId={gymId}
          memberId={memberId}
          theme={theme}
          cache={instructionsCache}
          mediaCache={mediaCache}
          onClose={() => setSelectedExercise(null)}
        />
      )}

      {/* Guided plan-request wizard */}
      <WorkoutPlanModal
        visible={showModal}
        theme={theme}
        defaultDays={defaultDays}
        defaultEmphasis={defaultEmphasis}
        onClose={() => setShowModal(false)}
        onGenerate={generate}
      />

      {/* Swap-exercise reason sheet */}
      <SwapExerciseModal
        target={swapTarget}
        theme={theme}
        onClose={() => setSwapTarget(null)}
        onConfirm={(reason) => {
          const t = swapTarget;
          setSwapTarget(null);
          if (t) swapExercise(t.day, t.sectionTitle, t.ex, reason);
        }}
      />
    </>
  );
}

/** A horizontal scroller of day pills, or rows that wrap when large text would push most pills off the screen. */
function DayPillRow({
  wrap,
  style,
  wrapStyle,
  children,
}: {
  wrap: boolean;
  style: ViewStyle;
  wrapStyle: ViewStyle;
  children: React.ReactNode;
}) {
  if (wrap) return <View style={[style, wrapStyle]}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={style}>
      {children}
    </ScrollView>
  );
}

const SWAP_REASONS = ['No equipment for this', 'Too hard', 'Too easy', "Don't like it"];

function SwapExerciseModal({
  target,
  theme,
  onClose,
  onConfirm,
}: {
  target: { day: string; sectionTitle: string; ex: WorkoutExercise } | null;
  theme: ReturnType<typeof useTheme>['theme'];
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (target) setReason('');
  }, [target]);

  return (
    <Modal visible={target !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.modalContainer} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Swap exercise</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={24} color={C.text} />
          </Pressable>
        </View>

        <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: SPACING.md }}>
          {target && (
            <View style={[styles.swapCurrentCard, { borderColor: theme.primary + '30' }]}>
              <Icon name="barbell-outline" size={20} color={theme.accentText} />
              <Text style={styles.swapCurrentName}>{target.ex.name}</Text>
            </View>
          )}

          <View>
            <Text style={styles.inputLabel}>Why swap it? (optional)</Text>
            <Text style={styles.inputHint}>
              Tell the coach and it&apos;ll avoid similar ones — e.g. no barbell, no cable machine.
            </Text>
          </View>

          <View style={styles.swapChips}>
            {SWAP_REASONS.map((r) => {
              const active = reason === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => setReason(active ? '' : r)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.swapChip,
                    { borderColor: active ? theme.primary : C.border, backgroundColor: active ? theme.primary + '18' : 'transparent' },
                  ]}
                >
                  <Text style={[styles.swapChipText, { color: active ? theme.accentText : C.textSecondary }]}>{r}</Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            style={styles.mealInput}
            placeholder="Or type a reason…"
            placeholderTextColor={C.textMuted}
            value={reason}
            onChangeText={setReason}
            maxLength={200}
          />

          <Pressable
            style={[styles.generateBtn, styles.mealGenerateBtn, { backgroundColor: theme.primary }]}
            onPress={() => onConfirm(reason)}
            accessibilityRole="button"
            accessibilityLabel="Find alternative"
          >
            <Icon name="swap-horizontal" size={16} color={theme.onPrimary} />
            <Text style={styles.generateBtnText}>Find alternative</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Immutably swap a single exercise (matched by day + section + name) in the week plan. */
/** What VoiceOver reads for an exercise card: "Air Bike, 3 sets, 30 sec, 1 minute rest. Keep a steady pace". */
function exerciseCardLabel(ex: WorkoutExercise): string {
  const parts = [ex.name];
  if (ex.sets != null) parts.push(`${ex.sets} ${ex.sets === 1 ? 'set' : 'sets'}`);
  if (ex.reps != null) {
    const { value, unit } = formatPlanReps(ex.reps);
    parts.push(unit ? `${value} ${unit}` : value);
  }
  if (ex.restSec != null) parts.push(`${spokenRest(ex.restSec)} rest`);
  return parts.join(', ') + (ex.tip ? `. ${ex.tip}` : '');
}

function replaceExercise(
  plan: WorkoutWeekPlan | null,
  dayName: string,
  sectionTitle: string,
  oldName: string,
  next: WorkoutExercise,
): WorkoutWeekPlan | null {
  if (!plan) return plan;
  return {
    ...plan,
    weekPlan: plan.weekPlan.map((d) =>
      d.day !== dayName
        ? d
        : {
            ...d,
            sections: d.sections.map((s) =>
              s.title !== sectionTitle
                ? s
                : { ...s, exercises: s.exercises.map((e) => (e.name === oldName ? next : e)) },
            ),
          },
    ),
  };
}

function fitnessGoalToEmphasis(goal: string | null | undefined): WorkoutEmphasis {
  switch (goal) {
    case 'LOSE_WEIGHT':
      return 'BURN_FAT';
    case 'BUILD_MUSCLE':
      return 'BUILD_MUSCLE';
    default:
      return 'BALANCED';
  }
}

// ─── Workout Plan: guided animated question flow ──────────────────────────────

type WizardIcon = IconName;
type WorkoutStepKey = 'focus' | 'emphasis' | 'days' | 'length' | 'review';
const WORKOUT_STEPS: WorkoutStepKey[] = ['focus', 'emphasis', 'days', 'length', 'review'];

const FOCUS_OPTIONS: { value: WorkoutFocus; icon: WizardIcon; title: string; sub: string }[] = [
  { value: 'AUTO', icon: 'sparkles-outline', title: 'Let the coach decide', sub: 'Balanced split from your profile' },
  { value: 'FULL_BODY', icon: 'body-outline', title: 'Full body', sub: 'Everything, every session' },
  { value: 'UPPER_BODY', icon: 'barbell-outline', title: 'Upper body', sub: 'Chest, back, shoulders, arms' },
  { value: 'LOWER_BODY', icon: 'walk-outline', title: 'Lower body', sub: 'Legs and glutes' },
  { value: 'CORE', icon: 'fitness-outline', title: 'Core & abs', sub: 'Midsection and stability' },
];

const EMPHASIS_OPTIONS: { value: WorkoutEmphasis; icon: WizardIcon; title: string; sub: string }[] = [
  { value: 'BALANCED', icon: 'options-outline', title: 'Balanced', sub: 'A bit of everything' },
  { value: 'BUILD_MUSCLE', icon: 'barbell-outline', title: 'Build muscle', sub: 'Hypertrophy, moderate-heavy' },
  { value: 'BURN_FAT', icon: 'flame-outline', title: 'Burn fat', sub: 'Higher reps, short rest' },
  { value: 'STRENGTH', icon: 'trending-up-outline', title: 'Get stronger', sub: 'Heavy, low reps' },
  { value: 'ENDURANCE', icon: 'pulse-outline', title: 'Endurance', sub: 'High reps, conditioning' },
];

const DAY_OPTIONS = [2, 3, 4, 5, 6];
const LENGTH_OPTIONS = [30, 45, 60, 75];

function focusLabel(v: WorkoutFocus): string {
  return FOCUS_OPTIONS.find((o) => o.value === v)?.title ?? 'Balanced';
}
function emphasisLabel(v: WorkoutEmphasis): string {
  return EMPHASIS_OPTIONS.find((o) => o.value === v)?.title ?? 'Balanced';
}

function WorkoutPlanModal({
  visible,
  theme,
  defaultDays,
  defaultEmphasis,
  onClose,
  onGenerate,
}: {
  visible: boolean;
  theme: ReturnType<typeof useTheme>['theme'];
  defaultDays: number;
  defaultEmphasis: WorkoutEmphasis;
  onClose: () => void;
  onGenerate: (params: WorkoutPlanRequest) => void;
}) {
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);

  const [stepIndex, setStepIndex] = useState(0);
  const [focus, setFocus] = useState<WorkoutFocus>('AUTO');
  const [emphasis, setEmphasis] = useState<WorkoutEmphasis>(defaultEmphasis);
  const [days, setDays] = useState(defaultDays);
  const [length, setLength] = useState(45);

  const anim = useRef(new Animated.Value(1)).current;
  const dirRef = useRef(1);

  // Reset to profile defaults each time the wizard opens.
  useEffect(() => {
    if (visible) {
      setStepIndex(0);
      setFocus('AUTO');
      setEmphasis(defaultEmphasis);
      setDays(defaultDays);
      setLength(45);
    }
  }, [visible, defaultDays, defaultEmphasis]);

  // Slide + fade the question in whenever the step changes.
  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, [stepIndex, anim]);

  const step = WORKOUT_STEPS[stepIndex];
  const goNext = () => { dirRef.current = 1; setStepIndex((i) => Math.min(i + 1, WORKOUT_STEPS.length - 1)); };
  const goBack = () => { dirRef.current = -1; setStepIndex((i) => Math.max(i - 1, 0)); };

  // Register the choice visually, then glide to the next question.
  const pick = (apply: () => void) => {
    apply();
    setTimeout(goNext, 220);
  };

  const submit = () => {
    onGenerate({
      focus: focus === 'AUTO' ? undefined : focus, // AUTO defers to the member's profile/goal
      emphasis,
      daysPerWeek: days,
      sessionMinutes: length,
    });
  };

  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [dirRef.current * 36, 0] });

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Build my plan</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={24} color={C.text} />
          </Pressable>
        </View>

        {/* Progress dots */}
        <View style={styles.wizardProgress}>
          {WORKOUT_STEPS.map((key, i) => (
            <View
              key={key}
              style={[
                styles.wizardDot,
                i <= stepIndex && { backgroundColor: theme.primary },
                i === stepIndex && styles.wizardDotActive,
              ]}
            />
          ))}
        </View>

        <Animated.View style={[styles.wizardBody, { opacity: anim, transform: [{ translateX }] }]}>
          {step === 'focus' && (
            <WizardQuestion styles={styles} title="What do you want to focus on?" sub="Pick a target area for this week.">
              {FOCUS_OPTIONS.map((o) => (
                <OptionCard
                  key={o.value}
                  theme={theme}
                  icon={o.icon}
                  title={o.title}
                  sub={o.sub}
                  selected={focus === o.value}
                  onPress={() => pick(() => setFocus(o.value))}
                />
              ))}
            </WizardQuestion>
          )}

          {step === 'emphasis' && (
            <WizardQuestion styles={styles} title="What's the goal for this plan?" sub="This shapes reps, rest and intensity.">
              {EMPHASIS_OPTIONS.map((o) => (
                <OptionCard
                  key={o.value}
                  theme={theme}
                  icon={o.icon}
                  title={o.title}
                  sub={o.sub}
                  selected={emphasis === o.value}
                  onPress={() => pick(() => setEmphasis(o.value))}
                />
              ))}
            </WizardQuestion>
          )}

          {step === 'days' && (
            <WizardQuestion styles={styles} title="How many days a week?" sub="We'll spread the sessions out.">
              <View style={styles.segmentRow}>
                {DAY_OPTIONS.map((n) => (
                  <Pressable
                    key={n}
                    style={[styles.segment, days === n && { backgroundColor: theme.primary, borderColor: theme.primary }]}
                    onPress={() => pick(() => setDays(n))}
                    accessibilityRole="button"
                    accessibilityLabel={`${n} days`}
                    accessibilityState={{ selected: days === n }}
                  >
                    <Text style={[styles.segmentText, days === n && { color: theme.onPrimary }]}>{n}</Text>
                  </Pressable>
                ))}
              </View>
            </WizardQuestion>
          )}

          {step === 'length' && (
            <WizardQuestion styles={styles} title="How long per session?" sub="Roughly how much time you have.">
              <View style={styles.segmentRow}>
                {LENGTH_OPTIONS.map((n) => (
                  <Pressable
                    key={n}
                    style={[styles.segment, length === n && { backgroundColor: theme.primary, borderColor: theme.primary }]}
                    onPress={() => pick(() => setLength(n))}
                    accessibilityRole="button"
                    accessibilityLabel={`${n} minutes`}
                    accessibilityState={{ selected: length === n }}
                  >
                    <Text style={[styles.segmentText, length === n && { color: theme.onPrimary }]}>{n}m</Text>
                  </Pressable>
                ))}
              </View>
            </WizardQuestion>
          )}

          {step === 'review' && (
            <WizardQuestion styles={styles} title="Ready to go" sub="Here's what your coach will build.">
              <View style={styles.reviewCard}>
                <ReviewRow styles={styles} C={C} icon="locate-outline" label="Focus" value={focusLabel(focus)} />
                <ReviewRow styles={styles} C={C} icon="trophy-outline" label="Goal" value={emphasisLabel(emphasis)} />
                <ReviewRow styles={styles} C={C} icon="calendar-outline" label="Days / week" value={String(days)} />
                <ReviewRow styles={styles} C={C} icon="time-outline" label="Session" value={`${length} min`} />
              </View>
              <Pressable
                style={[styles.generateBtn, styles.mealGenerateBtn, { backgroundColor: theme.primary }]}
                onPress={submit}
                accessibilityRole="button"
                accessibilityLabel="Generate my plan"
              >
                <Icon name="sparkles" size={16} color={theme.onPrimary} />
                <Text style={styles.generateBtnText}>Generate my plan</Text>
              </Pressable>
            </WizardQuestion>
          )}
        </Animated.View>

        {stepIndex > 0 && (
          <Pressable style={styles.retakeBtn} onPress={goBack} accessibilityRole="button" accessibilityLabel="Back">
            <Icon name="arrow-back" size={16} color={C.textMuted} />
            <Text style={styles.retakeBtnText}>Back</Text>
          </Pressable>
        )}
      </View>
    </Modal>
  );
}

function WizardQuestion({
  styles,
  title,
  sub,
  children,
}: {
  styles: ReturnType<typeof makeStyles>;
  title: string;
  sub: string;
  children: React.ReactNode;
}) {
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.wizardQuestion} keyboardShouldPersistTaps="handled">
      <Text style={styles.wizardQTitle}>{title}</Text>
      <Text style={styles.wizardQSub}>{sub}</Text>
      <View style={{ gap: SPACING.sm }}>{children}</View>
    </ScrollView>
  );
}

function OptionCard({
  theme,
  icon,
  title,
  sub,
  selected,
  onPress,
}: {
  theme: ReturnType<typeof useTheme>['theme'];
  icon: WizardIcon;
  title: string;
  sub: string;
  selected: boolean;
  onPress: () => void;
}) {
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  return (
    <Pressable
      style={[
        styles.optionCard,
        { borderColor: selected ? theme.primary : C.border, backgroundColor: selected ? theme.primary + '14' : 'transparent' },
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      accessibilityState={{ selected }}
    >
      <View style={[styles.optionIcon, { backgroundColor: theme.primary + '18' }]}>
        <Icon name={icon} size={20} color={theme.accentText} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionSub}>{sub}</Text>
      </View>
      <Icon
        name={selected ? 'checkmark-circle' : 'chevron-forward'}
        size={selected ? 24 : 20}
        filled={selected}
        color={selected ? theme.accentText : C.textMuted}
      />
    </Pressable>
  );
}

function ReviewRow({
  styles,
  C,
  icon,
  label,
  value,
}: {
  styles: ReturnType<typeof makeStyles>;
  C: ColorPalette;
  icon: WizardIcon;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.reviewRow}>
      <Icon name={icon} size={16} color={C.textSecondary} />
      <Text style={styles.reviewLabel}>{label}</Text>
      <Text style={styles.reviewValue}>{value}</Text>
    </View>
  );
}

// ─── Exercise Detail Modal ────────────────────────────────────────────────────

function ExerciseDetailModal({
  exercise,
  gymId,
  memberId,
  theme,
  cache,
  mediaCache,
  onClose,
}: {
  exercise: WorkoutExercise;
  gymId: string;
  memberId: string;
  theme: ReturnType<typeof useTheme>['theme'];
  cache: React.RefObject<Map<string, ExerciseInstructions>>;
  mediaCache: React.RefObject<Map<string, ExerciseMedia | null>>;
  onClose: () => void;
}) {
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  const [instructions, setInstructions] = useState<ExerciseInstructions | null>(
    cache.current.get(exercise.name) ?? null,
  );
  const [loading, setLoading] = useState(!cache.current.has(exercise.name));
  const [media, setMedia] = useState<ExerciseMedia | null>(mediaCache.current.get(exercise.name) ?? null);

  useEffect(() => {
    if (cache.current.has(exercise.name)) return;
    aiService
      .getExerciseInstructions(gymId, memberId, exercise.name)
      .then((data) => {
        cache.current.set(exercise.name, data);
        setInstructions(data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [exercise.name, gymId, memberId, cache]);

  useEffect(() => {
    if (mediaCache.current.has(exercise.name)) return;
    aiService
      .getExerciseMedia(gymId, memberId, exercise.name)
      .then((data) => {
        mediaCache.current.set(exercise.name, data);
        setMedia(data);
      })
      .catch(() => mediaCache.current.set(exercise.name, null));
  }, [exercise.name, gymId, memberId, mediaCache]);

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.exModalContainer}>
        {/* Header */}
        <View style={styles.exModalHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.exModalTitle}>{exercise.name}</Text>
            {/* Sets / reps / rest summary */}
            <View style={styles.exModalStats}>
              {exercise.sets != null && (
                <Text style={[styles.exModalStat, { color: theme.accentText }]}>
                  {exercise.sets} {exercise.sets === 1 ? 'set' : 'sets'}
                </Text>
              )}
              {exercise.reps != null && (
                <Text style={[styles.exModalStat, { color: theme.accentText }]}>
                  {[formatPlanReps(exercise.reps).value, formatPlanReps(exercise.reps).unit].filter(Boolean).join(' ')}
                </Text>
              )}
              {exercise.restSec != null && (
                <Text style={styles.exModalStat}>{exercise.restSec}s rest</Text>
              )}
            </View>
          </View>
          <Pressable onPress={onClose} style={styles.exModalClose} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={24} color={C.textMuted} />
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.exModalLoading}>
            <AppLoader />
            <Text style={styles.exModalLoadingText}>Loading instructions…</Text>
          </View>
        ) : !instructions ? (
          <View style={styles.exModalLoading}>
            <Icon name="alert-circle-outline" size={48} color={C.textMuted} />
            <Text style={styles.exModalLoadingText}>Could not load instructions</Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.exModalBody}>

            {/* Muscle map */}
            {media?.muscleClipUrl && media.muscleGroup ? (
              <MuscleMapClip
                uri={media.muscleClipUrl}
                muscleLabel={media.muscleGroup.replace(/_/g, ' ')}
                height={MUSCLE_CLIP_HEIGHT}
              />
            ) : null}

            {media ? <ExercisePhotos urls={media.imageUrls} /> : null}

            {/* Target muscles */}
            <View style={styles.exSection}>
              <Text style={styles.exSectionLabel}>Target muscles</Text>
              <View style={styles.muscleRow}>
                {instructions.targetMuscles.map((m) => (
                  <View key={m} style={[styles.musclePill, { backgroundColor: theme.primary + '18' }]}>
                    <Text style={[styles.musclePillText, { color: theme.accentText }]}>{m}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Steps */}
            <View style={styles.exSection}>
              <Text style={styles.exSectionLabel}>How to do it</Text>
              {instructions.steps.map((step, i) => (
                <View key={i} style={styles.stepRow}>
                  <View style={[styles.stepNum, { backgroundColor: theme.primary }]}>
                    <Text style={styles.stepNumText}>{i + 1}</Text>
                  </View>
                  <Text style={styles.stepText}>{step}</Text>
                </View>
              ))}
            </View>

            {/* Common mistakes */}
            <View style={styles.exSection}>
              <Text style={styles.exSectionLabel}>Common mistakes</Text>
              {instructions.commonMistakes.map((m, i) => (
                <View key={i} style={styles.mistakeRow}>
                  <Icon name="close-circle-outline" size={16} color={C.error} />
                  <Text style={styles.mistakeText}>{m}</Text>
                </View>
              ))}
            </View>

            {/* Modifications */}
            <View style={styles.exSection}>
              <Text style={styles.exSectionLabel}>Modifications</Text>
              <View style={styles.modCard}>
                <View style={styles.modRow}>
                  <Icon name="arrow-down-circle-outline" size={16} color={C.textMuted} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modLabel}>Easier</Text>
                    <Text style={styles.modText}>{instructions.easier}</Text>
                  </View>
                </View>
                <View style={[styles.modRow, { marginTop: SPACING.sm }]}>
                  <Icon name="arrow-up-circle-outline" size={16} color={theme.accentText} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.modLabel, { color: theme.accentText }]}>Harder</Text>
                    <Text style={styles.modText}>{instructions.harder}</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Form tip from plan */}
            {exercise.tip && (
              <View style={[styles.exSection, styles.tipCard]}>
                <Icon name="bulb-outline" size={16} color={theme.accentText} />
                <Text style={styles.tipCardText}>{exercise.tip}</Text>
              </View>
            )}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

// ─── Nutrition Tab ────────────────────────────────────────────────────────────

/** Parse a persisted/generated meal-plan JSON string; null if it isn't structured. */
function parseMealPlan(raw: string | null): MealPlan | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (p && Array.isArray(p.meals) && p.meals.length > 0) return p as MealPlan;
  } catch {
    // Legacy plain-text plan (pre-structured) — caller falls back to text.
  }
  return null;
}

function NutritionTab({ gymId, memberId, theme }: TabProps) {
  const toast = useToast();
  const router = useRouter();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [initialising, setInitialising] = useState(true);
  const [showModal, setShowModal] = useState(false);

  // Load the saved plan on mount so it survives navigating away and back
  // (mirrors the workout tab — the plan is persisted server-side per member).
  useEffect(() => {
    if (!gymId || !memberId) return;
    aiService
      .getLatestMealPlan(gymId, memberId)
      .then((saved) => {
        if (saved) {
          setSuggestion(saved.suggestion);
          setGeneratedAt(saved.generatedAt);
        }
      })
      .catch(() => {})
      .finally(() => setInitialising(false));
  }, [gymId, memberId]);

  const mealIdem = useIdempotencyKey();
  const generate = useCallback(
    async (params: MealPlanRequest) => {
      if (!gymId || !memberId) return;
      setShowModal(false);
      setLoading(true);
      try {
        const res = await aiService.getMealSuggestion(gymId, memberId, params, mealIdem.keyFor(params));
        mealIdem.done();
        setSuggestion(res.suggestion);
        setGeneratedAt(new Date().toISOString());
      } catch (err) {
        toast.show(memberAiErrorMessage(err, 'Could not generate a meal plan. Try again.'), { tone: 'error' });
      } finally {
        setLoading(false);
      }
    },
    [gymId, memberId, toast, mealIdem],
  );

  const plan = useMemo(() => parseMealPlan(suggestion), [suggestion]);

  return (
    <>
      <ScrollView style={styles.tabContent} contentContainerStyle={styles.tabContentInner}>
        <View style={styles.heroCard}>
          <View style={[styles.iconCircle, { backgroundColor: theme.primary + '18' }]}>
            <Icon name="nutrition-outline" size={32} color={theme.accentText} />
          </View>
          <Text style={styles.heroTitle}>Meal plan</Text>
          <Text style={styles.heroSub}>
            Tell the coach what you need and get a meal plan tailored to your goal and macros.
          </Text>
          <Pressable
            style={[styles.generateBtn, { backgroundColor: theme.primary }, (loading || initialising) && styles.generateBtnDisabled]}
            onPress={() => setShowModal(true)}
            disabled={loading || initialising || !memberId}
            accessibilityRole="button"
            accessibilityLabel={suggestion ? 'New meal plan' : 'Create meal plan'}
            accessibilityState={{ disabled: loading || initialising || !memberId, busy: loading }}
          >
            {loading ? (
              <ActivityIndicator color={theme.onPrimary} size="small" />
            ) : (
              <>
                <Icon name="sparkles" size={16} color={theme.onPrimary} />
                <Text style={styles.generateBtnText}>{suggestion ? 'New meal plan' : 'Create meal plan'}</Text>
              </>
            )}
          </Pressable>
          <HealthDataOffNote what="meal plans don't" style={styles.healthNote} testID="meal-health-data-note" />
        </View>

        {/* Meals are logged in one place, Nutrition, so its totals, targets and badges count them. */}
        <Pressable
          style={styles.nutritionLink}
          onPress={() => router.push('/(member)/nutrition')}
          accessibilityRole="button"
          accessibilityLabel="Log meals in Nutrition"
          accessibilityHint="Opens Nutrition, where you log what you eat"
        >
          <Icon name="restaurant-outline" size={20} color={theme.accentText} />
          <Text style={styles.nutritionLinkText}>Log meals in Nutrition</Text>
          <Icon name="chevron-forward" size={16} color={C.textMuted} />
        </Pressable>

        {loading && (
          <AiGeneratingLoader
            icon="nutrition"
            title="Building your meal plan"
            messages={MEAL_LOADING_MESSAGES}
          />
        )}

        {initialising && !loading && (
          <View style={styles.mealLoading}>
            <AppLoader />
          </View>
        )}

        {!loading && !initialising && plan && (
          <MealPlanView plan={plan} generatedAt={generatedAt} theme={theme} />
        )}

        {/* Legacy plain-text plan fallback (pre-structured) */}
        {!loading && !initialising && !plan && suggestion && (
          <SuggestionCard text={suggestion} icon="nutrition-outline" theme={theme} generatedAt={generatedAt} />
        )}
      </ScrollView>

      {/* Outside the ScrollView: touches in a Modal still pass through its React ancestors, and this ScrollView's
          default keyboardShouldPersistTaps would take the first tap to close the number pad. */}
      <MealPlanModal
        visible={showModal}
        theme={theme}
        onClose={() => setShowModal(false)}
        onGenerate={generate}
      />
    </>
  );
}

// ─── Meal Plan: guided request modal ──────────────────────────────────────────

function MealPlanModal({
  visible,
  theme,
  onClose,
  onGenerate,
}: {
  visible: boolean;
  theme: ReturnType<typeof useTheme>['theme'];
  onClose: () => void;
  onGenerate: (params: MealPlanRequest) => void;
}) {
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  const [mode, setMode] = useState<MealPlanMode | null>(null);
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [mealCount, setMealCount] = useState(3);

  const reset = () => {
    setMode(null);
    setCalories('');
    setProtein('');
    setMealCount(3);
  };
  const close = () => { reset(); onClose(); };

  const cal = parseInt(calories, 10);
  const prot = parseInt(protein, 10);
  const minCalories = mode === 'FULL_DAY' ? MEAL_PLAN_MIN_FULL_DAY_CALORIES : MEAL_PLAN_MIN_CALORIES;
  // Checked here so an out-of-range number is fixed in place instead of being sent and refused.
  const calorieError =
    Number.isFinite(cal) && (cal < minCalories || cal > MEAL_PLAN_MAX_CALORIES)
      ? `Enter ${minCalories.toLocaleString()}–${MEAL_PLAN_MAX_CALORIES.toLocaleString()} kcal, or leave it blank.`
      : null;
  const proteinError =
    mode === 'SINGLE_MEAL' && Number.isFinite(prot) && prot > MEAL_PLAN_MAX_PROTEIN_G
      ? `Up to ${MEAL_PLAN_MAX_PROTEIN_G} g, or leave it blank.`
      : null;
  const invalid = calorieError !== null || proteinError !== null;

  const submit = () => {
    if (!mode || invalid) return;
    onGenerate({
      mode,
      targetCalories: Number.isFinite(cal) && cal > 0 ? cal : undefined,
      mealCount: mode === 'FULL_DAY' ? mealCount : undefined,
      targetProteinG: mode === 'SINGLE_MEAL' && Number.isFinite(prot) && prot > 0 ? prot : undefined,
    });
    reset();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.modalContainer} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>{mode ? 'Plan details' : 'What do you need?'}</Text>
          <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={24} color={C.text} />
          </Pressable>
        </View>

        <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: SPACING.md }}>
          {!mode ? (
            <>
              <ModeCard
                theme={theme}
                icon="today-outline"
                title="Full day plan"
                sub="Meals for the whole day, split how you like"
                onPress={() => setMode('FULL_DAY')}
              />
              <ModeCard
                theme={theme}
                icon="restaurant-outline"
                title="Just this meal"
                sub="One meal for right now, hit a protein target"
                onPress={() => setMode('SINGLE_MEAL')}
              />
            </>
          ) : (
            <>
              <View>
                <Text style={styles.inputLabel}>Target calories (optional)</Text>
                <TextInput
                  style={styles.mealInput}
                  placeholder={mode === 'FULL_DAY' ? 'e.g. 2000 for the day' : 'e.g. 600 for this meal'}
                  placeholderTextColor={C.textMuted}
                  keyboardType="number-pad"
                  value={calories}
                  onChangeText={setCalories}
                  accessibilityLabel="Target calories"
                />
                {calorieError ? (
                  <Text style={styles.fieldError} accessibilityLiveRegion="polite" testID="meal-plan-calories-error">
                    {calorieError}
                  </Text>
                ) : (
                  <Text style={styles.inputHint}>Leave blank and the coach estimates from your profile.</Text>
                )}
              </View>

              {mode === 'FULL_DAY' ? (
                <View>
                  <Text style={styles.inputLabel}>Split into how many meals?</Text>
                  <View style={styles.segmentRow}>
                    {[3, 4, 5, 6].map((n) => (
                      <Pressable
                        key={n}
                        style={[
                          styles.segment,
                          mealCount === n && { backgroundColor: theme.primary, borderColor: theme.primary },
                        ]}
                        onPress={() => setMealCount(n)}
                        accessibilityRole="button"
                        accessibilityLabel={`${n} meals`}
                        accessibilityState={{ selected: mealCount === n }}
                      >
                        <Text style={[styles.segmentText, mealCount === n && { color: theme.onPrimary }]}>{n}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : (
                <View>
                  <Text style={styles.inputLabel}>Target protein (optional)</Text>
                  <TextInput
                    style={styles.mealInput}
                    placeholder="e.g. 40 g"
                    placeholderTextColor={C.textMuted}
                    keyboardType="number-pad"
                    value={protein}
                    onChangeText={setProtein}
                    accessibilityLabel="Target protein in grams"
                  />
                  {proteinError ? (
                    <Text style={styles.fieldError} accessibilityLiveRegion="polite" testID="meal-plan-protein-error">
                      {proteinError}
                    </Text>
                  ) : null}
                </View>
              )}

              <Pressable
                style={[styles.generateBtn, styles.mealGenerateBtn, { backgroundColor: theme.primary }, invalid && styles.generateBtnDisabled]}
                onPress={submit}
                disabled={invalid}
                accessibilityRole="button"
                accessibilityLabel="Generate plan"
                accessibilityState={{ disabled: invalid }}
              >
                <Icon name="sparkles" size={16} color={theme.onPrimary} />
                <Text style={styles.generateBtnText}>Generate plan</Text>
              </Pressable>

              <Pressable style={styles.retakeBtn} onPress={() => setMode(null)} accessibilityRole="button" accessibilityLabel="Back">
                <Icon name="arrow-back" size={16} color={C.textMuted} />
                <Text style={styles.retakeBtnText}>Back</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ModeCard({
  theme,
  icon,
  title,
  sub,
  onPress,
}: {
  theme: ReturnType<typeof useTheme>['theme'];
  icon: IconName;
  title: string;
  sub: string;
  onPress: () => void;
}) {
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  return (
    <Pressable
      style={[styles.modeCard, { borderColor: theme.primary + '30' }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
    >
      <View style={[styles.iconCircle, { backgroundColor: theme.primary + '18', width: 48, height: 48, borderRadius: 24, marginBottom: 0 }]}>
        <Icon name={icon} size={24} color={theme.accentText} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.modeCardTitle}>{title}</Text>
        <Text style={styles.modeCardSub}>{sub}</Text>
      </View>
      <Icon name="chevron-forward" size={20} color={C.textMuted} />
    </Pressable>
  );
}

// ─── Meal Plan: structured renderer ───────────────────────────────────────────

function MealPlanView({
  plan,
  generatedAt,
  theme,
}: {
  plan: MealPlan;
  generatedAt: string | null;
  theme: ReturnType<typeof useTheme>['theme'];
}) {
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  const dateLabel = generatedAt
    ? new Date(generatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : null;

  return (
    <>
      {/* Summary header */}
      <View style={[styles.planHeader, { backgroundColor: theme.primary + '18', borderColor: theme.primary + '30' }]}>
        <View style={styles.planHeaderRow}>
          <Icon name="nutrition-outline" size={20} color={theme.accentText} />
          <Text style={[styles.planFocus, { color: theme.accentText }]}>{plan.title}</Text>
        </View>
        <View style={styles.planMeta}>
          <View style={styles.planMetaItem}>
            <Icon name="flame-outline" size={16} color={C.textSecondary} />
            <Text style={styles.planMetaText}>{plan.totalCalories} kcal</Text>
          </View>
          <View style={styles.planMetaItem}>
            <Icon name="barbell-outline" size={16} color={C.textSecondary} />
            <Text style={styles.planMetaText}>{plan.totalProteinG}g protein</Text>
          </View>
          {dateLabel && (
            <View style={styles.planMetaItem}>
              <Icon name="calendar-outline" size={16} color={C.textSecondary} />
              <Text style={styles.planMetaText}>{dateLabel}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Meal cards */}
      {plan.meals.map((meal, i) => (
        <View key={i} style={styles.mealCard}>
          <View style={styles.mealCardHeader}>
            <Text style={styles.mealCardName}>{meal.name}</Text>
            <Text style={[styles.mealCardCals, { color: theme.accentText }]}>{meal.calories} kcal</Text>
          </View>
          <View style={styles.macroRow}>
            <MacroChip label="Protein" value={`${meal.proteinG}`} unit="g" theme={theme} />
            <MacroChip label="Carbs" value={`${meal.carbsG}`} unit="g" theme={theme} />
            <MacroChip label="Fat" value={`${meal.fatG}`} unit="g" theme={theme} />
          </View>
          <View style={styles.mealItems}>
            {meal.items.map((item, j) => (
              <View key={j} style={styles.mealItemRow}>
                <View style={[styles.mealItemDot, { backgroundColor: theme.accentText }]} />
                <Text style={styles.mealItemText}>{item}</Text>
              </View>
            ))}
          </View>
        </View>
      ))}

      {/* Tips */}
      {plan.tips.length > 0 && (
        <View style={styles.suggestionCard}>
          <View style={styles.suggestionCardHeader}>
            <Icon name="bulb-outline" size={16} color={theme.accentText} />
            <Text style={[styles.suggestionCardLabel, { color: theme.accentText }]}>Tips</Text>
          </View>
          {plan.tips.map((tip, i) => (
            <View key={i} style={styles.mistakeRow}>
              <Icon name="checkmark-circle-outline" size={16} color={theme.accentText} />
              <Text style={styles.mistakeText}>{tip}</Text>
            </View>
          ))}
        </View>
      )}
    </>
  );
}

// ─── Shared Components ────────────────────────────────────────────────────────

function SuggestionCard({
  text,
  icon,
  theme,
  generatedAt,
}: {
  text: string;
  icon: IconName;
  theme: ReturnType<typeof useTheme>['theme'];
  generatedAt?: string | null;
}) {
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  const dateLabel = generatedAt
    ? new Date(generatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : null;
  return (
    <View style={styles.suggestionCard}>
      <View style={styles.suggestionCardHeader}>
        <Icon name={icon} size={16} color={theme.accentText} />
        <Text style={[styles.suggestionCardLabel, { color: theme.accentText }]}>AI response</Text>
        {dateLabel && <Text style={styles.suggestionCardDate}>Generated {dateLabel}</Text>}
      </View>
      <Text style={styles.suggestionText}>{text}</Text>
    </View>
  );
}

function MacroChip({
  label,
  value,
  unit,
  theme,
}: {
  label: string;
  value: string;
  unit?: string;
  theme: ReturnType<typeof useTheme>['theme'];
}) {
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  return (
    <View style={[styles.macroChip, { backgroundColor: theme.primary + '12' }]}>
      <Text style={[styles.macroValue, { color: theme.accentText }]}>
        {value}{unit ? <Text style={styles.macroUnit}> {unit}</Text> : null}
      </Text>
      <Text style={styles.macroLabel}>{label}</Text>
    </View>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface TabProps {
  gymId: string;
  memberId: string | null;
  theme: ReturnType<typeof useTheme>['theme'];
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const makeStyles = (C: ColorPalette, onAccent: string) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },
  chatLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
  },
  chatLinkIconOnly: {
    width: 44,
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  chatLinkText: {
    fontSize: 14,
    ...FONT.semibold,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  tab: {
    flex: 1,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {},
  tabText: {
    fontSize: 13,
    ...FONT.medium,
    color: C.textMuted,
  },
  tabTextActive: {
    ...FONT.semibold,
  },
  tabContent: {
    flex: 1,
  },
  tabContentInner: {
    padding: SPACING.md,
    gap: SPACING.md,
  },
  heroCard: {
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: C.border,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  heroTitle: {
    fontSize: 18,
    ...FONT.bold,
    color: C.text,
  },
  heroSub: {
    fontSize: 13,
    color: C.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  generateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.sm,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.button,
    marginTop: SPACING.sm,
  },
  generateBtnDisabled: {
    opacity: 0.6,
  },
  nutritionLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: SIZE.buttonStaff,
    paddingHorizontal: SPACING.md,
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: C.border,
  },
  nutritionLinkText: {
    flex: 1,
    fontSize: 14,
    ...FONT.semibold,
    color: C.text,
  },
  healthNote: {
    textAlign: 'center',
    marginTop: SPACING.sm,
  },
  generateBtnText: {
    fontSize: 14,
    ...FONT.semibold,
    color: onAccent,
  },
  suggestionCard: {
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: C.border,
  },
  suggestionCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  suggestionCardLabel: {
    fontSize: 12,
    ...FONT.semibold,
  },
  suggestionCardDate: {
    marginLeft: 'auto',
    fontSize: 11,
    color: C.textMuted,
    ...FONT.regular,
  },
  suggestionText: {
    fontSize: 14,
    color: C.text,
    lineHeight: 22,
  },
  // Diary tab
  // Modal
  modalContainer: {
    flex: 1,
    backgroundColor: C.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  // Takes the width Close leaves, so a long title wraps instead of pushing Close off the screen.
  modalTitle: {
    flex: 1,
    fontSize: 18,
    ...FONT.bold,
    color: C.text,
  },
  modalBody: {
    flex: 1,
    padding: SPACING.lg,
  },
  inputLabel: {
    fontSize: 14,
    ...FONT.semibold,
    color: C.text,
    marginBottom: SPACING.sm,
  },
  analyseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    borderWidth: 1.5,
    borderRadius: RADIUS.control,
    paddingVertical: SPACING.sm,
    marginBottom: SPACING.md,
  },
  analyseBtnDisabled: {
    opacity: 0.5,
  },
  analyseBtnText: {
    fontSize: 14,
    ...FONT.semibold,
  },
  macroRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    flexWrap: 'wrap',
    marginBottom: SPACING.sm,
  },
  macroChip: {
    borderRadius: RADIUS.sm,
    paddingVertical: 6,
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    minWidth: 70,
  },
  macroValue: {
    fontSize: 14,
    ...FONT.bold,
  },
  macroLabel: {
    fontSize: 11,
    color: C.textMuted,
    marginTop: 2,
  },

  // Photo modal
  macroUnit: {
    fontSize: 10,
    color: C.textMuted,
    ...FONT.regular,
  },
  retakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.sm,
  },
  retakeBtnText: {
    fontSize: 13,
    color: C.textMuted,
    ...FONT.regular,
  },
  // Exercise card footer: the tap hint, then (for stacked cards) Swap, which drops below it when both don't fit.
  cardFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
  },
  cardTapHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 1,
  },
  cardTapHintText: {
    fontSize: 10,
    color: C.textMuted,
    ...FONT.regular,
  },
  swapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minWidth: 62,
    minHeight: 26,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  swapBtnText: {
    fontSize: 11,
    ...FONT.semibold,
  },
  swapCurrentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
  },
  swapCurrentName: {
    flex: 1,
    fontSize: 15,
    ...FONT.semibold,
    color: C.text,
  },
  swapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  swapChip: {
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
  },
  swapChipText: {
    fontSize: 13,
    ...FONT.semibold,
  },
  // Exercise detail modal
  exModalContainer: {
    flex: 1,
    backgroundColor: C.background,
  },
  exModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    gap: SPACING.sm,
  },
  exModalTitle: {
    fontSize: 20,
    ...FONT.bold,
    color: C.text,
  },
  exModalStats: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  exModalStat: {
    fontSize: 13,
    ...FONT.medium,
    color: C.textSecondary,
  },
  exModalClose: {
    padding: 4,
    marginTop: 2,
  },
  exModalLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  exModalLoadingText: {
    fontSize: 14,
    color: C.textMuted,
    ...FONT.regular,
  },
  exModalBody: {
    padding: SPACING.lg,
    gap: SPACING.lg,
    paddingBottom: 40,
  },
  exSection: {
    gap: SPACING.sm,
  },
  exSectionLabel: {
    fontSize: 11,
    ...FONT.semibold,
    color: C.textMuted,
  },
  muscleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  musclePill: {
    paddingVertical: 4,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.pill,
  },
  musclePillText: {
    fontSize: 13,
    ...FONT.semibold,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  stepNumText: {
    fontSize: 11,
    ...FONT.bold,
    color: onAccent,
  },
  stepText: {
    flex: 1,
    fontSize: 14,
    color: C.text,
    ...FONT.regular,
    lineHeight: 22,
  },
  mistakeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  mistakeText: {
    flex: 1,
    fontSize: 14,
    color: C.textSecondary,
    ...FONT.regular,
    lineHeight: 20,
  },
  modCard: {
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: C.border,
    padding: SPACING.md,
  },
  modRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  modLabel: {
    fontSize: 11,
    ...FONT.semibold,
    color: C.textMuted,
    marginBottom: 2,
  },
  modText: {
    fontSize: 13,
    color: C.text,
    ...FONT.regular,
    lineHeight: 19,
  },
  tipCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: C.border,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  tipCardText: {
    flex: 1,
    fontSize: 13,
    color: C.textSecondary,
    ...FONT.regular,
    lineHeight: 19,
  },
  planDate: {
    fontSize: 12,
    color: C.textMuted,
    ...FONT.regular,
    textAlign: 'center',
    marginTop: -SPACING.xs,
  },
  // Day selector
  dayPillRow: {
    gap: SPACING.sm,
    paddingVertical: 2,
  },
  dayPillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayPill: {
    paddingVertical: 6,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    alignItems: 'center',
    gap: 3,
  },
  dayPillText: {
    fontSize: 13,
    ...FONT.semibold,
    color: C.textSecondary,
  },
  dayPillTextActive: {
    color: onAccent,
  },
  todayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  // Workout plan cards
  workoutEmpty: {
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: C.border,
  },
  planHeader: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  planHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  planFocus: {
    flexShrink: 1,
    fontSize: 17,
    ...FONT.bold,
  },
  planMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
    marginTop: 2,
  },
  planMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  planMetaText: {
    fontSize: 12,
    color: C.textSecondary,
    ...FONT.regular,
  },
  sectionBlock: {
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 13,
    ...FONT.semibold,
    color: C.textSecondary,
    paddingHorizontal: 2,
  },
  // Runs to the screen edges so the last card scrolls fully into view with the same inset as the first.
  exerciseCarousel: {
    marginHorizontal: -SPACING.md,
  },
  exerciseRow: {
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingBottom: 4,
  },
  exerciseCard: {
    width: 200,
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
  },
  exerciseList: {
    gap: SPACING.sm,
  },
  exerciseCardStacked: {
    width: '100%',
  },
  // Starts level with the card's top edge (see BUG-0123 in the card); the padding insets the pill.
  swapCorner: {
    position: 'absolute',
    top: 0,
    right: 0,
    padding: SPACING.sm,
  },
  // Grows so the footer sits at the bottom when a neighbouring card is taller.
  exerciseCardBody: {
    flexGrow: 1,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    gap: SPACING.sm,
  },
  exerciseName: {
    fontSize: 14,
    ...FONT.bold,
    color: C.text,
    lineHeight: 20,
  },
  exerciseStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: C.border,
    borderRadius: RADIUS.pill,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  statValue: {
    fontSize: 12,
    ...FONT.semibold,
  },
  statLabel: {
    fontSize: 11,
    color: C.textMuted,
    ...FONT.regular,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    marginTop: 2,
  },
  tipText: {
    flex: 1,
    fontSize: 11,
    color: C.textMuted,
    ...FONT.regular,
    lineHeight: 16,
  },
  // Meal plan (Phase 2)
  mealLoading: {
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xl,
  },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.md,
  },
  modeCardTitle: {
    fontSize: 15,
    ...FONT.bold,
    color: C.text,
  },
  modeCardSub: {
    fontSize: 12,
    color: C.textSecondary,
    ...FONT.regular,
    lineHeight: 17,
    marginTop: 2,
  },
  mealInput: {
    backgroundColor: C.surface,
    borderRadius: RADIUS.control,
    borderWidth: 1,
    borderColor: C.border,
    padding: SPACING.md,
    fontSize: 15,
    color: C.text,
  },
  inputHint: {
    fontSize: 11,
    color: C.textMuted,
    ...FONT.regular,
    marginTop: SPACING.xs,
  },
  fieldError: {
    fontSize: 12,
    color: C.error,
    ...FONT.regular,
    marginTop: SPACING.xs,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.control,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
  },
  segmentText: {
    fontSize: 15,
    ...FONT.semibold,
    color: C.textSecondary,
  },
  mealGenerateBtn: {
    justifyContent: 'center',
    paddingVertical: SPACING.md,
    marginTop: SPACING.sm,
  },
  mealCard: {
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: C.border,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  mealCardHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  mealCardName: {
    flexShrink: 1,
    fontSize: 15,
    ...FONT.bold,
    color: C.text,
  },
  mealCardCals: {
    fontSize: 13,
    ...FONT.semibold,
  },
  mealItems: {
    gap: SPACING.xs,
    marginTop: 2,
  },
  mealItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  mealItemDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 7,
  },
  mealItemText: {
    flex: 1,
    fontSize: 13,
    color: C.text,
    ...FONT.regular,
    lineHeight: 19,
  },

  // ── Workout plan wizard ──
  wizardProgress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  wizardDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: C.border,
  },
  wizardDotActive: {
    width: 22,
  },
  wizardBody: {
    flex: 1,
  },
  wizardQuestion: {
    padding: SPACING.lg,
    paddingTop: SPACING.md,
    gap: SPACING.sm,
  },
  wizardQTitle: {
    fontSize: 22,
    ...FONT.bold,
    color: C.text,
  },
  wizardQSub: {
    fontSize: 14,
    color: C.textSecondary,
    ...FONT.regular,
    marginBottom: SPACING.sm,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    borderWidth: 1,
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
  },
  optionIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTitle: {
    fontSize: 15,
    ...FONT.semibold,
    color: C.text,
  },
  optionSub: {
    fontSize: 12,
    color: C.textMuted,
    ...FONT.regular,
    marginTop: 1,
  },
  reviewCard: {
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: C.border,
    padding: SPACING.md,
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  // Wraps, so at the large text sizes the value moves under the label instead of breaking mid-word beside it.
  reviewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: 4,
  },
  reviewLabel: {
    fontSize: 13,
    color: C.textSecondary,
    ...FONT.regular,
  },
  reviewValue: {
    flexGrow: 1,
    flexShrink: 1,
    textAlign: 'right',
    fontSize: 14,
    ...FONT.semibold,
    color: C.text,
  },
});
