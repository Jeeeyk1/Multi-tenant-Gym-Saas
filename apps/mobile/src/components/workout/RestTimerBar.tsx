import React, { useEffect, useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutDown,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SHADOW_1, SPACING } from '../../constants/theme';
import { spokenRest } from '../../lib/exercise-format';
import { haptic } from '../../lib/haptics';
import type { AlertPermission } from '../../lib/rest-timer-notification';
import { Text } from '../Text';
import { Icon, PressableScale } from '../ui';
import { restRemainingSeconds, type RestState } from './active-workout';
import { useRestAlertNotice } from './use-rest-alert-notice';

const RING_SIZE = 56;
/**
 * Text in fixed shapes gets a fixed cap (as for set numbers): the clock fits "10:00" inside the 56 pt ring, and the
 * ±15 labels fit their 44 pt buttons. VoiceOver reads the ring's own label, so nothing is lost at larger sizes.
 */
const CLOCK_MAX_FONT_SCALE = 1.1;
const BUTTON_MAX_FONT_SCALE = 1.3;
const RING_STROKE = 5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const TICK_MS = 1000;
const ADJUST_SECONDS = 15;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
// Brings the small bell-off button up to a 44 pt target.
const BELL_HIT_SLOP = 10;
// The ring is the timer's one element for screen readers; these labels repeat it.
const HIDDEN_FROM_READERS = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

interface RestTimerBarProps {
  rest: RestState;
  exerciseName: string;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
  /** null until checked. Anything but granted shows that alerts are off. */
  alertPermission: AlertPermission | null;
  /** Shows the system prompt; only offered while the system still allows asking. */
  onRequestAlerts: () => void;
}

/**
 * Countdown between sets, above Finish. Counts from the stored end time, so it stays right after a restart. The
 * end-of-rest cue and clearing live in ActiveWorkoutProvider, so they happen on any screen.
 */
export function RestTimerBar({ rest, exerciseName, onAdjust, onSkip, alertPermission, onRequestAlerts }: RestTimerBarProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [now, setNow] = useState(() => Date.now());
  const remaining = restRemainingSeconds(rest, now);
  const isOver = remaining === 0;
  const fraction = Math.min(1, Math.max(0, remaining / Math.max(1, rest.totalSeconds)));

  // A new rest or a ±15 s change re-reads the clock at once instead of showing the old time until the next tick.
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [rest.endsAt]);

  // The ring glides between ticks; with Reduce Motion it steps.
  const progress = useSharedValue(fraction);
  useEffect(() => {
    progress.value = withTiming(fraction, {
      duration: TICK_MS,
      easing: Easing.linear,
      reduceMotion: ReduceMotion.System,
    });
  }, [fraction, progress]);
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: RING_LENGTH * (1 - progress.value) }));

  const notice = useRestAlertNotice(alertPermission !== null && alertPermission !== 'granted');
  const openAlerts = () => (alertPermission === 'askable' ? onRequestAlerts() : Linking.openSettings());
  const alertsLabel =
    alertPermission === 'askable'
      ? 'Rest alerts are off. Turn on notifications.'
      : 'Rest alerts are off. Open settings to turn on notifications.';

  const adjust = (delta: number) => {
    haptic.tap();
    onAdjust(delta);
  };

  return (
    <Animated.View
      entering={FadeInDown.springify().damping(18).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.reduceMotion(ReduceMotion.System)}
      style={styles.bar}
    >
      <View style={styles.row}>
        <View
          style={styles.ring}
          accessible
          accessibilityRole="timer"
          accessibilityLabel={isOver ? 'Rest over' : `Rest, ${spokenRest(remaining)} left`}
        >
          <Svg width={RING_SIZE} height={RING_SIZE} style={styles.ringSvg}>
            <Circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RING_RADIUS} stroke={C.border} strokeWidth={RING_STROKE} fill="none" />
            <AnimatedCircle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={theme.primary}
              strokeWidth={RING_STROKE}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={RING_LENGTH}
              animatedProps={ringProps}
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>
          {isOver ? (
            <Icon name="checkmark" size={24} color={theme.accentText} />
          ) : (
            <Text style={styles.clock} maxFontSizeMultiplier={CLOCK_MAX_FONT_SCALE} numberOfLines={1}>
              {formatClock(remaining)}
            </Text>
          )}
        </View>

        <View style={styles.labels}>
          <View style={styles.titleRow}>
            <Text style={styles.title} {...HIDDEN_FROM_READERS}>
              {isOver ? 'Rest over' : 'Rest'}
            </Text>
            {notice === 'compact' ? (
              <PressableScale
                onPress={openAlerts}
                hitSlop={BELL_HIT_SLOP}
                style={styles.bell}
                accessibilityRole="button"
                accessibilityLabel={alertsLabel}
              >
                <Icon name="notifications-off" size={16} color={C.textMuted} />
              </PressableScale>
            ) : null}
          </View>
          <Text variant="caption" style={{ color: C.textMuted }} numberOfLines={1} {...HIDDEN_FROM_READERS}>
            {isOver ? 'Time for your next set' : exerciseName}
          </Text>
        </View>

        <PressableScale
          onPress={() => adjust(-ADJUST_SECONDS)}
          disabled={isOver}
          style={styles.button}
          accessibilityRole="button"
          accessibilityLabel="15 seconds less"
        >
          <Text style={styles.buttonText} maxFontSizeMultiplier={BUTTON_MAX_FONT_SCALE} numberOfLines={1}>
            −15
          </Text>
        </PressableScale>
        <PressableScale
          onPress={() => adjust(ADJUST_SECONDS)}
          disabled={isOver}
          style={styles.button}
          accessibilityRole="button"
          accessibilityLabel="15 seconds more"
        >
          <Text style={styles.buttonText} maxFontSizeMultiplier={BUTTON_MAX_FONT_SCALE} numberOfLines={1}>
            +15
          </Text>
        </PressableScale>
        <PressableScale
          onPress={() => {
            haptic.tap();
            onSkip();
          }}
          style={[styles.button, { backgroundColor: theme.primary }]}
          accessibilityRole="button"
          accessibilityLabel="Skip rest"
        >
          <Icon name="play-skip-forward" size={20} color={theme.onPrimary} />
        </PressableScale>
      </View>

      {notice === 'full' ? (
        <PressableScale onPress={openAlerts} style={styles.alertsOff} accessibilityRole="button" accessibilityLabel={alertsLabel}>
          <Icon name="notifications-off-outline" size={16} color={C.textMuted} />
          <Text variant="caption" style={{ color: C.textMuted }}>
            Alerts are off, so you won&apos;t be told when the phone is locked.
          </Text>
          <Text variant="caption" style={[styles.settingsLink, { color: C.text }]}>
            {alertPermission === 'askable' ? 'Turn on' : 'Settings'}
          </Text>
        </PressableScale>
      ) : null}
    </Animated.View>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    bar: {
      ...SHADOW_1,
      gap: SPACING.xs,
      padding: SPACING.sm,
      marginBottom: SPACING.sm,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
    ring: { width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' },
    ringSvg: { position: 'absolute' },
    clock: { fontSize: 14, color: C.text, ...FONT.bold, fontVariant: ['tabular-nums'] },
    labels: { flex: 1, minWidth: 0 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
    title: { fontSize: 15, color: C.text, ...FONT.semibold },
    bell: { padding: SPACING.xs },
    button: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.lg,
      backgroundColor: C.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: { fontSize: 14, color: C.text, ...FONT.semibold, fontVariant: ['tabular-nums'] },
    alertsOff: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACING.xs, paddingHorizontal: SPACING.xs },
    settingsLink: { ...FONT.semibold, textDecorationLine: 'underline' },
  });
}
