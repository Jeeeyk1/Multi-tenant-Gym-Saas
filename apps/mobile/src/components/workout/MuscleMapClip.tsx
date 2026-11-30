import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useReducedMotion } from 'react-native-reanimated';
import { Skeleton } from '../ui';
import { RADIUS } from '../../constants/theme';

/** Clips are rendered at 450×600 (design/muscle-clips). */
const CLIP_ASPECT_RATIO = 3 / 4;
/** With reduced motion the clip stays paused here, where the muscle glows brightest. */
const PEAK_GLOW_SECONDS = 0.7;

interface MuscleMapClipProps {
  uri: string;
  /** Read out by screen readers, e.g. "side delts". */
  muscleLabel: string;
  height: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Looping muscle-map video for an exercise. expo-video caches the file on disk, so each clip downloads once.
 * Shows a skeleton while loading and nothing if the clip can't load.
 */
export function MuscleMapClip({ uri, muscleLabel, height, style }: MuscleMapClipProps) {
  const reduceMotion = useReducedMotion();
  const player = useVideoPlayer({ uri, useCaching: true }, (p) => {
    p.loop = true;
    p.muted = true;
    // Don't pause the member's music.
    p.audioMixingMode = 'mixWithOthers';
    p.keepScreenOnWhilePlaying = false;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  useEffect(() => {
    if (status !== 'readyToPlay') return;
    if (reduceMotion) {
      player.currentTime = PEAK_GLOW_SECONDS;
    } else {
      player.play();
    }
  }, [status, reduceMotion, player]);

  if (status === 'error') return null;

  const size = { width: height * CLIP_ASPECT_RATIO, height };
  return (
    <View
      style={[styles.frame, size, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Muscles worked: ${muscleLabel}`}
    >
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        allowsPictureInPicture={false}
      />
      {status !== 'readyToPlay' && <Skeleton height={height} radius={RADIUS.lg} style={StyleSheet.absoluteFill} />}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'center',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
});
