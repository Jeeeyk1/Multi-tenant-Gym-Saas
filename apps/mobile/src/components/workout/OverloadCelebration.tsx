import React, { useEffect, useMemo } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SHADOW_1, SPACING } from '../../constants/theme';
import { haptic } from '../../lib/haptics';
import { Text } from '../Text';

const AUTO_DISMISS_MS = 2500;
const BURST_PIECES = 14;
const BURST_RADIUS = 150;
const BURST_MS = 900;
const PIECE_SIZE = 8;
/** Below the screen header, so the title and back button stay visible. */
const TOP_OFFSET = 64;

export interface Celebration {
  /** Library exercise id; the component is keyed on it so each celebration plays from the start. */
  exerciseId: string;
  exerciseName: string;
  /** "New best: 62.5 kg", "+40 kg volume", …; null when there's nothing specific to say. */
  gain: string | null;
}

interface OverloadCelebrationProps {
  celebration: Celebration;
  onDismiss: () => void;
}

/** One piece of the burst: flies out from the centre and fades. */
function BurstPiece({ angle, color }: { angle: number; color: string }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(1, { duration: BURST_MS, easing: Easing.out(Easing.cubic) });
  }, [progress]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [
      { translateX: Math.cos(angle) * BURST_RADIUS * progress.value },
      { translateY: Math.sin(angle) * BURST_RADIUS * progress.value },
      { scale: 1 - progress.value * 0.4 },
    ],
  }));
  return <Animated.View style={[burstStyles.piece, { backgroundColor: color }, style]} />;
}

/**
 * "Great job!" when an exercise first beats last time. A card near the top that doesn't block the workout: taps
 * anywhere else (set ticks, the rest bar) go through. Tapping the card, or waiting 2.5 s, dismisses it. With Reduce
 * Motion there's no burst and no zoom. It announces itself once; the screen skips its own "done" announcement.
 */
export function OverloadCelebration({ celebration, onDismiss }: OverloadCelebrationProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const message = `You beat your last ${celebration.exerciseName} workout. Keep going!`;

  useEffect(() => {
    haptic.success();
    AccessibilityInfo.announceForAccessibility(`Great job! ${message} ${celebration.gain ?? ''}`);
    const id = setTimeout(onDismiss, AUTO_DISMISS_MS);
    return () => clearTimeout(id);
  }, [message, celebration.gain, onDismiss]);

  const colors = [theme.primary, theme.gradient[1], C.success];

  return (
    <Animated.View
      entering={FadeIn.duration(150)}
      exiting={FadeOut.duration(200)}
      style={[styles.layer, { paddingTop: insets.top + TOP_OFFSET }]}
      pointerEvents="box-none"
    >
      <View style={styles.anchor} pointerEvents="box-none">
        {reduceMotion ? null : (
          <View style={styles.burst} pointerEvents="none">
            {Array.from({ length: BURST_PIECES }, (_, i) => (
              <BurstPiece key={i} angle={(i / BURST_PIECES) * Math.PI * 2} color={colors[i % colors.length]} />
            ))}
          </View>
        )}
        <Animated.View entering={reduceMotion ? FadeIn : ZoomIn.springify().damping(14)}>
          <Pressable
            onPress={onDismiss}
            style={styles.card}
            accessibilityRole="button"
            accessibilityLabel={`Great job! ${message} ${celebration.gain ?? ''}`}
            accessibilityHint="Dismisses the message"
          >
          <View style={[styles.badge, { backgroundColor: theme.primary }]}>
            <Ionicons name="trophy" size={32} color={theme.onPrimary} />
          </View>
          <Text variant="h1" style={{ color: C.text }}>
            Great job!
          </Text>
          <Text variant="body" style={styles.message}>
            {message}
          </Text>
          {celebration.gain ? (
            <View style={[styles.gain, { backgroundColor: theme.primaryMuted }]}>
              <Ionicons name="trending-up" size={16} color={C.text} />
              <Text style={styles.gainText}>{celebration.gain}</Text>
            </View>
          ) : null}
          </Pressable>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const burstStyles = StyleSheet.create({
  piece: { position: 'absolute', width: PIECE_SIZE, height: PIECE_SIZE, borderRadius: PIECE_SIZE / 2 },
});

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    layer: { ...StyleSheet.absoluteFillObject, zIndex: 10, paddingHorizontal: SPACING.md },
    anchor: { alignItems: 'center' },
    burst: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
    card: {
      ...SHADOW_1,
      alignItems: 'center',
      gap: SPACING.sm,
      padding: SPACING.lg,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
      maxWidth: 360,
    },
    badge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: SPACING.xs },
    message: { color: C.textSecondary, textAlign: 'center' },
    gain: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      marginTop: SPACING.xs,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.xs + 2,
      borderRadius: RADIUS.pill,
    },
    gainText: { fontSize: 15, color: C.text, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  });
}
