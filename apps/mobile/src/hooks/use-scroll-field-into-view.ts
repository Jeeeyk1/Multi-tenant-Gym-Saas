import { useCallback, useEffect, useRef } from 'react';
import {
  Keyboard,
  type EmitterSubscription,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type View,
} from 'react-native';

/** Room left above the focused field, so its label stays in view. */
const FIELD_TOP_MARGIN = 16;

/**
 * Scrolls a form so the focused field sits near the top of what the keyboard leaves visible, which also keeps the
 * field after it in view. A ScrollView only scrolls for the keyboard when the keyboard's frame changes, so moving
 * from one field to the next with "next" (keyboard already up) would otherwise leave the new field under it.
 * Waits for the keyboard when it's still opening, so the scroll range includes the keyboard-avoiding padding.
 * Pass `scrollRef`, `onScroll` and `scrollEventThrottle` to the ScrollView.
 */
export function useScrollFieldIntoView() {
  const scrollRef = useRef<ScrollView>(null);
  // A measurement relative to the ScrollView already subtracts how far it has scrolled, so it's added back.
  const offsetY = useRef(0);
  const pending = useRef<EmitterSubscription | null>(null);

  useEffect(() => () => pending.current?.remove(), []);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetY.current = e.nativeEvent.contentOffset.y;
  }, []);

  const scrollFieldIntoView = useCallback((field: View | null) => {
    const scroll = () => {
      const scrollView = scrollRef.current?.getNativeScrollRef();
      if (!field || !scrollView) return;
      field.measureLayout(scrollView, (_x, y) => {
        scrollRef.current?.scrollTo({ y: Math.max(0, offsetY.current + y - FIELD_TOP_MARGIN), animated: true });
      });
    };
    pending.current?.remove();
    pending.current = null;
    if (Keyboard.isVisible()) {
      scroll();
      return;
    }
    pending.current = Keyboard.addListener('keyboardDidShow', () => {
      pending.current?.remove();
      pending.current = null;
      scroll();
    });
  }, []);

  return { scrollRef, onScroll, scrollEventThrottle: 16, scrollFieldIntoView };
}
