import React, { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useScrollOffset,
  useSharedValue,
  withSpring,
  type AnimatedRef,
  type DerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SHADOW_1, SPACING } from '../../constants/theme';
import { SPRING } from '../../theme/motion';
import { haptic } from '../../lib/haptics';

const GAP = SPACING.sm;
const LIFT_SCALE = 1.03;
/** Distance from the top or bottom of the scroll view at which a dragged row starts scrolling it. */
const AUTO_SCROLL_EDGE = 80;
/** Scroll speed in points per frame when the dragged row is right at the edge. */
const AUTO_SCROLL_MAX_SPEED = 12;

/** The scroll view a SortableList sits in, so a dragged row can scroll it. */
export interface SortableScroll {
  // Reanimated 4.1's ref constraint rejects React Native 0.81's ScrollView type, so this uses its default.
  ref: AnimatedRef<React.Component>;
  offset: SharedValue<number>;
  viewportHeight: SharedValue<number>;
  contentHeight: SharedValue<number>;
}

/** Spread `scrollViewProps` on the Animated.ScrollView that contains the list, and pass `scroll` to it. */
export function useSortableScroll() {
  const ref = useAnimatedRef();
  const offset = useScrollOffset(ref);
  const viewportHeight = useSharedValue(0);
  const contentHeight = useSharedValue(0);

  const scroll = useMemo<SortableScroll>(
    () => ({ ref, offset, viewportHeight, contentHeight }),
    [ref, offset, viewportHeight, contentHeight],
  );
  const scrollViewProps = useMemo(
    () => ({
      ref,
      scrollEventThrottle: 16,
      onLayout: (e: LayoutChangeEvent) => {
        viewportHeight.value = e.nativeEvent.layout.height;
      },
      onContentSizeChange: (_width: number, height: number) => {
        contentHeight.value = height;
      },
    }),
    [ref, viewportHeight, contentHeight],
  );
  return { scroll, scrollViewProps };
}

function clamp(value: number, min: number, max: number) {
  'worklet';
  return Math.min(max, Math.max(min, value));
}

function indexByKey(keys: string[]): Record<string, number> {
  return Object.fromEntries(keys.map((key, index) => [key, index]));
}

/** Moves `key` to index `to`, shifting the rows in between by one. */
function movePositions(positions: Record<string, number>, key: string, to: number): Record<string, number> {
  'worklet';
  const from = positions[key];
  const next: Record<string, number> = {};
  for (const k of Object.keys(positions)) {
    const p = positions[k];
    if (k === key) next[k] = to;
    else if (from < to && p > from && p <= to) next[k] = p - 1;
    else if (from > to && p >= to && p < from) next[k] = p + 1;
    else next[k] = p;
  }
  return next;
}

/** Shared drag state for every row of one list. */
interface DragState {
  positions: SharedValue<Record<string, number>>;
  slot: SharedValue<number>;
  activeKey: SharedValue<string | null>;
  activeTop: DerivedValue<number>;
  startTop: SharedValue<number>;
  startIndex: SharedValue<number>;
  translation: SharedValue<number>;
  startScroll: SharedValue<number>;
  scrollOffset: SharedValue<number>;
}

interface SortableListProps<T extends { key: string }> {
  items: T[];
  /** From useSortableScroll(). The list must be a direct child of that scroll view's content. */
  scroll: SortableScroll;
  onMove: (from: number, to: number) => void;
  /** Called with true when a row is picked up and false when it is dropped (e.g. to pause scrolling). */
  onDragChange: (dragging: boolean) => void;
  /** Render the row and place `dragHandle` where it should be. Every row should have the same layout. */
  renderItem: (item: T, index: number, dragHandle: ReactNode) => ReactNode;
  renderHandle: () => ReactNode;
}

/**
 * A list reordered by dragging each row's handle. The row lifts with a spring, the others make room, and
 * the scroll view scrolls when the row is dragged near its edge. Screen-reader users reorder through the
 * row's own accessibility actions, so the handle is hidden from them.
 */
export function SortableList<T extends { key: string }>({
  items,
  scroll,
  onMove,
  onDragChange,
  renderItem,
  renderHandle,
}: SortableListProps<T>) {
  const keys = useMemo(() => items.map((i) => i.key), [items]);
  const [rowHeight, setRowHeight] = useState(0);
  const slotHeight = rowHeight + GAP;

  const positions = useSharedValue(indexByKey(keys));
  const slot = useSharedValue(slotHeight);
  const count = useSharedValue(keys.length);
  const listTop = useSharedValue(0);
  const activeKey = useSharedValue<string | null>(null);
  const startTop = useSharedValue(0);
  const startIndex = useSharedValue(0);
  const translation = useSharedValue(0);
  const startScroll = useSharedValue(0);
  const listHeight = useSharedValue(0);

  useEffect(() => {
    positions.value = indexByKey(keys);
    count.value = keys.length;
  }, [keys, positions, count]);

  useEffect(() => {
    slot.value = slotHeight;
  }, [slotHeight, slot]);

  // The dragged row's top inside the list: follows the finger, and the content when it auto-scrolls.
  const activeTop = useDerivedValue(() =>
    clamp(
      startTop.value + translation.value + scroll.offset.value - startScroll.value,
      0,
      Math.max(0, (count.value - 1) * slot.value),
    ),
  );

  useAnimatedReaction(
    () => (activeKey.value === null || slot.value <= 0 ? null : Math.round(activeTop.value / slot.value)),
    (target) => {
      const key = activeKey.value;
      if (target === null || key === null || positions.value[key] === target) return;
      positions.value = movePositions(positions.value, key, target);
      scheduleOnRN(haptic.tap);
    },
  );

  // Height follows the row count with the same spring the rows use, so content below moves with them.
  useAnimatedReaction(
    () => ({ height: Math.max(0, count.value * slot.value - GAP), slot: slot.value }),
    (next, prev) => {
      listHeight.value = prev === null || prev.slot !== next.slot ? next.height : withSpring(next.height, SPRING.gentle);
    },
  );
  const listStyle = useAnimatedStyle(() => ({ height: listHeight.value }));

  const autoScroll = useFrameCallback(() => {
    if (activeKey.value === null) return;
    const viewport = scroll.viewportHeight.value;
    const rowTop = listTop.value + activeTop.value - scroll.offset.value;
    const rowBottom = rowTop + slot.value - GAP;
    let speed = 0;
    if (rowTop < AUTO_SCROLL_EDGE) {
      speed = -AUTO_SCROLL_MAX_SPEED * (1 - Math.max(0, rowTop) / AUTO_SCROLL_EDGE);
    } else if (rowBottom > viewport - AUTO_SCROLL_EDGE) {
      speed = AUTO_SCROLL_MAX_SPEED * Math.min(1, (rowBottom - (viewport - AUTO_SCROLL_EDGE)) / AUTO_SCROLL_EDGE);
    }
    if (speed === 0) return;
    const maxOffset = Math.max(0, scroll.contentHeight.value - viewport);
    const next = clamp(scroll.offset.value + speed, 0, maxOffset);
    if (next !== scroll.offset.value) scrollTo(scroll.ref, 0, next, false);
  }, false);

  const handleLift = useCallback(() => {
    haptic.press();
    autoScroll.setActive(true);
    onDragChange(true);
  }, [autoScroll, onDragChange]);

  const handleDrop = useCallback(
    (from: number, to: number) => {
      haptic.press();
      autoScroll.setActive(false);
      onDragChange(false);
      if (from !== to) onMove(from, to);
    },
    [autoScroll, onDragChange, onMove],
  );

  const handleMeasure = useCallback((height: number) => {
    setRowHeight((current) => Math.max(current, height));
  }, []);

  const drag: DragState = {
    positions,
    slot,
    activeKey,
    activeTop,
    startTop,
    startIndex,
    translation,
    startScroll,
    scrollOffset: scroll.offset,
  };

  return (
    <Animated.View
      onLayout={(e) => {
        listTop.value = e.nativeEvent.layout.y;
      }}
      style={[listStyle, { opacity: rowHeight > 0 ? 1 : 0 }]}
    >
      {items.map((item, index) => (
        <SortableRow
          key={item.key}
          itemKey={item.key}
          initialTop={index * slotHeight}
          drag={drag}
          onLift={handleLift}
          onDrop={handleDrop}
          onMeasure={handleMeasure}
          handle={renderHandle()}
        >
          {(dragHandle) => renderItem(item, index, dragHandle)}
        </SortableRow>
      ))}
    </Animated.View>
  );
}

interface SortableRowProps {
  itemKey: string;
  initialTop: number;
  drag: DragState;
  onLift: () => void;
  onDrop: (from: number, to: number) => void;
  onMeasure: (height: number) => void;
  handle: ReactNode;
  children: (dragHandle: ReactNode) => ReactNode;
}

function SortableRow({ itemKey, initialTop, drag, onLift, onDrop, onMeasure, handle, children }: SortableRowProps) {
  const { positions, slot, activeKey, activeTop, startTop, startIndex, translation, startScroll, scrollOffset } = drag;
  const top = useSharedValue(initialTop);
  const lift = useSharedValue(0);

  // Slide to the row's slot when another row moves past it; jump when the slot size itself changes.
  useAnimatedReaction(
    () => ({ index: positions.value[itemKey], slot: slot.value }),
    (next, prev) => {
      if (activeKey.value === itemKey || next.index === undefined) return;
      const target = next.index * next.slot;
      if (prev === null || prev.index === undefined || prev.slot !== next.slot) top.value = target;
      else if (prev.index !== next.index) top.value = withSpring(target, SPRING.gentle);
    },
  );

  // Picks up on touch-down (not after the first move) so the row lifts the moment the handle is held.
  // Memoised so a re-render mid-drag (e.g. pausing the scroll view) doesn't reconfigure the gesture.
  const pan = useMemo(() => Gesture.Pan()
    .minDistance(0)
    .shouldCancelWhenOutside(false)
    .onBegin(() => {
      if (activeKey.value !== null) return;
      const index = positions.value[itemKey] ?? 0;
      startIndex.value = index;
      startTop.value = index * slot.value;
      translation.value = 0;
      startScroll.value = scrollOffset.value;
      activeKey.value = itemKey;
      lift.value = withSpring(1, SPRING.snappy);
      scheduleOnRN(onLift);
    })
    .onUpdate((e) => {
      translation.value = e.translationY;
    })
    .onFinalize(() => {
      if (activeKey.value !== itemKey) return;
      const to = positions.value[itemKey] ?? startIndex.value;
      top.value = activeTop.value;
      top.value = withSpring(to * slot.value, SPRING.gentle);
      lift.value = withSpring(0, SPRING.gentle);
      activeKey.value = null;
      scheduleOnRN(onDrop, startIndex.value, to);
    }), [itemKey, onLift, onDrop, positions, slot, activeKey, activeTop, startTop, startIndex, translation, startScroll, scrollOffset, top, lift]);

  const rowStyle = useAnimatedStyle(() => {
    const active = activeKey.value === itemKey;
    return {
      transform: [{ translateY: active ? activeTop.value : top.value }, { scale: 1 + (LIFT_SCALE - 1) * lift.value }],
      zIndex: active ? 1 : 0,
      elevation: SHADOW_1.elevation * lift.value,
      shadowOpacity: SHADOW_1.shadowOpacity * lift.value,
    };
  });

  const dragHandle = (
    <GestureDetector gesture={pan}>
      <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {handle}
      </View>
    </GestureDetector>
  );

  return (
    // Fading on an inner view: a translateY set on a view that is still entering is dropped, which left rows stacked.
    <Animated.View style={[styles.row, rowStyle]}>
      <Animated.View entering={FadeIn} exiting={FadeOut} onLayout={(e) => onMeasure(e.nativeEvent.layout.height)}>
        {children(dragHandle)}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    shadowColor: SHADOW_1.shadowColor,
    shadowOffset: SHADOW_1.shadowOffset,
    shadowRadius: SHADOW_1.shadowRadius,
  },
});
