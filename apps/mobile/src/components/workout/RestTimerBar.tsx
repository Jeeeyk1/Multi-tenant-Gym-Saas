import React, { useEffect, useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
import { PressableScale } from '../ui';
import { restRemainingSeconds, type RestState } from './active-workout';

const RING_SIZE = 56;
const RING_STROKE = 5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const TICK_MS = 1000;
const ADJUST_SECONDS = 15;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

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
            <Ionicons name="checkmark" size={22} color={theme.primary} />
          ) : (
            <Text style={styles.clock}>{formatClock(remaining)}</Text>
          )}
        </View>

        <View style={styles.labels} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text style={styles.title}>{isOver ? 'Rest over' : 'Rest'}</Text>
          <Text variant="caption" style={{ color: C.textMuted }} numberOfLines={1}>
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
          <Text style={styles.buttonText}>−15</Text>
        </PressableScale>
        <PressableScale
          onPress={() => adjust(ADJUST_SECONDS)}
          disabled={isOver}
          style={styles.button}
          accessibilityRole="button"
          accessibilityLabel="15 seconds more"
        >
          <Text style={styles.buttonText}>+15</Text>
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
          <Ionicons name="play-skip-forward" size={18} color={theme.onPrimary} />
        </PressableScale>
      </View>

      {alertPermission !== null && alertPermission !== 'granted' ? (
        <PressableScale
          onPress={() => (alertPermission === 'askable' ? onRequestAlerts() : Linking.openSettings())}
          style={styles.alertsOff}
          accessibilityRole="button"
          accessibilityLabel={
            alertPermission === 'askable'
              ? 'Rest alerts are off. Turn on notifications.'
              : 'Rest alerts are off. Open settings to turn on notifications.'
          }
        >
          <Ionicons name="notifications-off-outline" size={14} color={C.textMuted} />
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
    title: { fontSize: 15, color: C.text, ...FONT.semibold },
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
