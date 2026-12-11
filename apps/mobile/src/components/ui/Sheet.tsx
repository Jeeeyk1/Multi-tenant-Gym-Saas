import React, { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  useBottomSheetSpringConfigs,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { SPACING } from '../../constants/theme';
import { SPRING } from '../../theme/motion';
import { Text } from '../Text';
import { useTrackOverlay } from './overlays';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  /** Optional heading at the top of the sheet. */
  title?: string;
  children: ReactNode;
}

/**
 * Bottom sheet that sizes to its content (up to 85% of the screen), closes on drag down,
 * backdrop tap or Android back, and moves with the keyboard.
 * Inside a sheet, use `BottomSheetTextInput` from '@gorhom/bottom-sheet' instead of TextInput
 * so the keyboard pushes the sheet up.
 */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const ref = useRef<BottomSheetModal>(null);
  const animationConfigs = useBottomSheetSpringConfigs(SPRING.gentle);
  // Callers often clear their data when closing (`visible={item !== null}`); keep the last
  // content on screen so the sheet doesn't collapse while it slides away.
  const lastContent = useRef({ title, children });
  if (visible) lastContent.current = { title, children };

  // BottomSheetModal gets stuck (and ignores every later present()) if dismiss() runs before it has
  // opened, and it drops a present() made while it is still closing. So `visible` is applied only once
  // the modal reports where it is: opened (onChange) or fully closed (onDismiss).
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const isOpen = useRef(false);
  const isClosing = useRef(false);
  // Open from the moment it's asked to show until it has fully slid away.
  const [onScreen, setOnScreen] = useState(false);
  useTrackOverlay(visible || onScreen);

  useEffect(() => {
    if (visible) {
      if (!isOpen.current && !isClosing.current) ref.current?.present();
    } else if (isOpen.current && !isClosing.current) {
      isClosing.current = true;
      ref.current?.dismiss();
    }
  }, [visible]);

  const handleChange = useCallback((index: number) => {
    if (index < 0) return;
    isOpen.current = true;
    setOnScreen(true);
    // Closed while it was still opening: close it now that it can be dismissed.
    if (!visibleRef.current && !isClosing.current) {
      isClosing.current = true;
      ref.current?.dismiss();
    }
  }, []);

  const handleDismiss = useCallback(() => {
    const closedByUs = isClosing.current;
    isOpen.current = false;
    isClosing.current = false;
    setOnScreen(false);
    if (!closedByUs) onClose(); // dragged down, backdrop tap or Android back
    else if (visibleRef.current) ref.current?.present(); // reopened while it was closing
  }, [onClose]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" opacity={0.55} />
    ),
    [],
  );

  return (
    <BottomSheetModal
      ref={ref}
      onChange={handleChange}
      onDismiss={handleDismiss}
      maxDynamicContentSize={height * 0.85}
      animationConfigs={animationConfigs}
      backdropComponent={renderBackdrop}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backgroundStyle={{ backgroundColor: C.surface, borderRadius: 24 }}
      handleIndicatorStyle={{ backgroundColor: C.border, width: 40 }}
      accessible={false}
    >
      {/* "handled": with the keyboard open, a tap on a button (e.g. Save) acts at once instead of only closing the keyboard. */}
      <BottomSheetScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + SPACING.lg }]}
        keyboardShouldPersistTaps="handled"
      >
        {lastContent.current.title ? (
          <Text variant="h3" style={{ color: C.text }} accessibilityRole="header">
            {lastContent.current.title}
          </Text>
        ) : null}
        {lastContent.current.children}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: SPACING.sm, gap: 14 },
});
