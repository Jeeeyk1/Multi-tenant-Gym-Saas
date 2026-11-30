import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Linking, StyleSheet, View } from 'react-native';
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
import { getAlertPermission, type AlertPermission } from '../../lib/rest-timer-notification';
import { Text } from '../Text';
import { PressableScale } from '../ui';
import { restRemainingSeconds, type RestState } from './active-workout';

const RING_SIZE = 56;
const RING_STROKE = 5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const TICK_MS = 1000;
const ADJUST_SECONDS = 15;
/** How long "Rest over" stays before the bar goes away. */
const DONE_HOLD_MS = 1500;
/** Only a rest that ended while the screen was showing gets the haptic and announcement (not one long gone). */
const JUST_ENDED_MS = 2500;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Whether rest alerts can reach the member; re-checked when they come back from Settings. */
function useAlertPermission(): AlertPermission | null {
  const [permission, setPermission] = useState<AlertPermission | null>(null);
  useEffect(() => {
    let active = true;
    const check = () =>
      getAlertPermission().then((p) => {
        if (active) setPermission(p);
      });
    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);
  return permission;
}

interface RestTimerBarProps {
  rest: RestState;
  exerciseName: string;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
  /** The countdown reached zero and the "Rest over" moment has passed. */
  onEnd: () => void;
}

/** Countdown between sets, above Finish. Counts from the stored end time, so it stays right after a restart. */
export function RestTimerBar({ rest, exerciseName, onAdjust, onSkip, onEnd }: RestTimerBarProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const permission = useAlertPermission();
  const [now, setNow] = useState(() => Date.now());
  const remaining = restRemainingSeconds(rest, now);
  const isOver = remaining === 0;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  // The ring glides between ticks; with Reduce Motion it steps.
  const progress = useSharedValue(remaining / rest.totalSeconds);
  useEffect(() => {
    progress.value = withTiming(Math.min(1, remaining / rest.totalSeconds), {
      duration: TICK_MS,
      easing: Easing.linear,
      reduceMotion: ReduceMotion.System,
    });
  }, [remaining, rest.totalSeconds, progress]);
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: RING_LENGTH * (1 - progress.value) }));

  // Once per rest: cue the member if it ended in front of them, then clear it.
  const endedFor = useRef<string | null>(null);
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);
  useEffect(() => {
    if (!isOver || endedFor.current === rest.endsAt) return;
    endedFor.current = rest.endsAt;
    if (Date.now() - new Date(rest.endsAt).getTime() < JUST_ENDED_MS) {
      haptic.success();
      AccessibilityInfo.announceForAccessibility('Rest over');
    }
    const id = setTimeout(() => onEndRef.current(), DONE_HOLD_MS);
    return () => clearTimeout(id);
  }, [isOver, rest.endsAt]);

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

      {permission === 'denied' ? (
        <PressableScale
          onPress={() => Linking.openSettings()}
          style={styles.alertsOff}
          accessibilityRole="button"
          accessibilityLabel="Rest alerts are off. Open settings to turn on notifications."
        >
          <Ionicons name="notifications-off-outline" size={14} color={C.textMuted} />
          <Text variant="caption" style={{ color: C.textMuted }}>
            Alerts are off, so you won&apos;t be told when the phone is locked.
          </Text>
          <Text variant="caption" style={[styles.settingsLink, { color: C.text }]}>
            Settings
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
