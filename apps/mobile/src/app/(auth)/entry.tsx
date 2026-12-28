import React, { useState, useEffect, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Animated, ScrollView, AccessibilityInfo } from 'react-native';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Logo, Wordmark } from '../../components/Logo';
import { authService } from '../../services/auth.service';
import { gymCodeErrorMessage } from '../../lib/auth-errors';
import { useScrollFieldIntoView } from '../../hooks/use-scroll-field-into-view';
import { ResolvedCodeType } from '../../constants/enums';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { COLORS, SPACING, RADIUS, FONT, DEFAULT_ACCENT } from '../../constants/theme';

const SESSION_ENDED_MESSAGE = 'Your session has ended. Sign in again.';

export default function EntryScreen() {
  const router = useRouter();
  const { theme, setGymTheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { scrollRef, onScroll, scrollEventThrottle, scrollFieldIntoView } = useScrollFieldIntoView();
  // The code field, its error and Continue, scrolled into view together so Continue stays above the keyboard.
  const codeGroupRef = useRef<View>(null);
  const [code, setCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const logoScale = useRef(new Animated.Value(0.3)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const contentOpacity = useRef(new Animated.Value(0)).current;
  const contentY = useRef(new Animated.Value(20)).current;
  const { sessionEnded } = useAuth();

  useEffect(() => {
    if (sessionEnded) AccessibilityInfo.announceForAccessibility(SESSION_ENDED_MESSAGE);
  }, [sessionEnded]);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(logoScale, { toValue: 1, damping: 12, stiffness: 90, useNativeDriver: true }),
      Animated.timing(logoOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(500),
        Animated.parallel([
          Animated.timing(contentOpacity, { toValue: 1, duration: 500, useNativeDriver: true }),
          Animated.spring(contentY, { toValue: 0, damping: 14, useNativeDriver: true }),
        ]),
      ]),
    ]).start();
  }, []);

  const handleContinue = async () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      setError('Please enter your gym code');
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      const result = await authService.resolveCode(trimmed);
      // The app signs in to a gym only; the API says which kind of code this is.
      if (result.type !== ResolvedCodeType.GYM) {
        setError("That's an organisation code. Owners sign in on the web. Ask your gym for its gym code.");
        return;
      }
      await AsyncStorage.setItem('pending_gym_code', trimmed);
      await AsyncStorage.setItem('pending_gym_name', result.name ?? '');
      await AsyncStorage.setItem('pending_gym_logo', result.logoUrl ?? '');
      if (result.primaryColor || result.secondaryColor) {
        await setGymTheme(result.primaryColor ?? DEFAULT_ACCENT, result.secondaryColor ?? DEFAULT_ACCENT, result.logoUrl ?? null);
      }
      router.push('/(auth)/login');
    } catch (err: unknown) {
      setError(gymCodeErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={scrollEventThrottle}
        // The same inset at both ends keeps the centred form where it was; scrolled, it clears the status bar.
        contentContainerStyle={[styles.inner, { paddingTop: insets.top, paddingBottom: insets.top + SPACING.xxl }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <Animated.View
          style={[
            styles.logoSection,
            { opacity: logoOpacity, transform: [{ scale: logoScale }] },
          ]}
        >
          <Logo size={80} showText={false} />
          <Wordmark size={28} color={COLORS.text} />
          <Text style={styles.tagline}>Your gym, in your pocket</Text>
        </Animated.View>

        <Animated.View
          style={[
            styles.formSection,
            { opacity: contentOpacity, transform: [{ translateY: contentY }] },
          ]}
        >
          {sessionEnded && (
            <View style={styles.notice} accessibilityLiveRegion="polite">
              <Text style={styles.noticeText}>{SESSION_ENDED_MESSAGE}</Text>
            </View>
          )}
          <Text variant="h2" style={styles.heading} accessibilityRole="header">Join your gym</Text>
          <Text style={styles.subheading}>
            Enter your gym code. Ask your gym staff if you don't have it yet.
          </Text>

          <View ref={codeGroupRef} style={styles.codeGroup}>
            <TextInput
              style={[styles.input, error ? styles.inputError : null]}
              placeholder="e.g. DEVGYM"
              placeholderTextColor={COLORS.textMuted}
              value={code}
              onChangeText={(t) => {
                setCode(t.toUpperCase());
                setError(null);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={handleContinue}
              onFocus={() => scrollFieldIntoView(codeGroupRef.current)}
            />

            {error && <Text style={styles.errorText}>{error}</Text>}

            <TouchableOpacity
              style={[styles.buttonWrap, (isLoading || !code.trim()) && styles.buttonDisabled]}
              onPress={handleContinue}
              disabled={isLoading || !code.trim()}
              activeOpacity={0.85}
            >
              <View style={[styles.button, { backgroundColor: theme.primary }]}>
                {isLoading ? (
                  <ActivityIndicator color={theme.onPrimary} size="small" />
                ) : (
                  <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Continue</Text>
                )}
              </View>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  // Centred while it fits; at the largest text sizes, or with the keyboard up, it scrolls.
  inner: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  logoSection: {
    alignItems: 'center',
    marginBottom: SPACING.xxl,
    gap: SPACING.sm,
  },
  tagline: {
    color: COLORS.textSecondary,
    fontSize: 14,
    ...FONT.regular,
    marginTop: SPACING.xs,
  },
  formSection: {
    gap: SPACING.md,
  },
  // Same spacing as the form, so grouping the field with Continue doesn't move anything.
  codeGroup: { gap: SPACING.md },
  notice: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + SPACING.xs,
  },
  noticeText: {
    color: COLORS.text,
    fontSize: 14,
    ...FONT.medium,
  },
  heading: {
    color: COLORS.text,
    marginBottom: 2,
  },
  subheading: {
    fontSize: 14,
    color: COLORS.textSecondary,
    ...FONT.regular,
    marginBottom: SPACING.sm,
  },
  input: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
    color: COLORS.text,
    fontSize: 18,
    ...FONT.monoSemibold,
    letterSpacing: 2,
  },
  inputError: {
    borderColor: COLORS.error,
  },
  errorText: {
    color: COLORS.error,
    fontSize: 13,
    ...FONT.regular,
    marginTop: -SPACING.xs,
  },
  buttonWrap: {
    borderRadius: RADIUS.button,
    overflow: 'hidden',
    marginTop: SPACING.xs,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  button: {
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 16,
    ...FONT.semibold,
  },
});
