import React, { useState, useEffect, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView, type TextInput as RNTextInput } from 'react-native';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { readableAccent } from '../../theme/accent';
import { Logo, PoweredByFitOps } from '../../components/Logo';
import { GymLogo } from '../../components/GymLogo';
import { Icon } from '../../components/ui';
import { signInErrorMessage } from '../../lib/auth-errors';
import { useScrollFieldIntoView } from '../../hooks/use-scroll-field-into-view';
import { COLORS, SPACING, RADIUS, FONT } from '../../constants/theme';

const GYM_LOGO_HEIGHT = 64;

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { scrollRef, onScroll, scrollEventThrottle, scrollFieldIntoView } = useScrollFieldIntoView();
  const emailFieldRef = useRef<View>(null);
  const passwordFieldRef = useRef<View>(null);
  const passwordRef = useRef<RNTextInput>(null);
  const { theme } = useTheme();
  // Sign-in screens are always dark, so the link colour is checked against the dark background, not the member's mode.
  const linkColor = readableAccent(theme.primary, [COLORS.background]);
  const [gymName, setGymName] = useState('');
  const [gymLogo, setGymLogo] = useState('');
  const [gymCode, setGymCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    AsyncStorage.multiGet(['pending_gym_code', 'pending_gym_name', 'pending_gym_logo']).then((values) => {
      // Sign-in needs the gym code. Reached without one (e.g. straight after activating), ask for it first.
      if (!values[0][1]) {
        router.replace('/(auth)/entry');
        return;
      }
      setGymCode(values[0][1]);
      if (values[1][1]) setGymName(values[1][1]);
      if (values[2][1]) setGymLogo(values[2][1]);
    });
  }, [router]);

  // Opened from a link there may be no code screen behind this one.
  // Always the code screen: going back can land on Activate (opened by a link), not on the code screen.
  const changeCode = () => router.replace('/(auth)/entry');

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError('Please fill in all fields');
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      await signIn(gymCode, email.trim().toLowerCase(), password);
      router.replace('/');
    } catch (err: unknown) {
      setError(signInErrorMessage(err));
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
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity style={styles.backButton} onPress={changeCode} accessibilityRole="button" accessibilityLabel="Change code">
          <Icon name="chevron-back" size={16} color={linkColor} />
          <Text style={[styles.backText, { color: linkColor }]}>Change code</Text>
        </TouchableOpacity>

        {/* Gym identity header */}
        <View style={styles.header}>
          {gymLogo ? (
            <GymLogo uri={gymLogo} height={GYM_LOGO_HEIGHT} />
          ) : (
            <Logo size={GYM_LOGO_HEIGHT} showText={false} />
          )}
          {gymName ? (
            <Text style={styles.gymNameTitle}>{gymName}</Text>
          ) : null}
          <Text style={styles.subtitle}>Welcome back</Text>
        </View>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.form}>
          <View ref={emailFieldRef} style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              placeholder="your@email.com"
              placeholderTextColor={COLORS.textMuted}
              value={email}
              onChangeText={(t) => { setEmail(t); setError(null); }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              // "next" moves to Password with the keyboard still open.
              submitBehavior="submit"
              onSubmitEditing={() => passwordRef.current?.focus()}
              onFocus={() => scrollFieldIntoView(emailFieldRef.current)}
            />
          </View>

          <View ref={passwordFieldRef} style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.passwordRow}>
              <TextInput
                ref={passwordRef}
                style={[styles.input, { flex: 1 }]}
                placeholder="••••••••"
                placeholderTextColor={COLORS.textMuted}
                value={password}
                onChangeText={(t) => { setPassword(t); setError(null); }}
                secureTextEntry={!showPassword}
                returnKeyType="go"
                onSubmitEditing={handleLogin}
                onFocus={() => scrollFieldIntoView(passwordFieldRef.current)}
              />
              <TouchableOpacity
                style={styles.showHide}
                onPress={() => setShowPassword((v) => !v)}
              >
                <Text style={[styles.showHideText, { color: linkColor }]}>
                  {showPassword ? 'Hide' : 'Show'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={styles.forgot}
            onPress={() => router.push({ pathname: '/(auth)/forgot-password', params: { email: email.trim() } })}
            accessibilityRole="link"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={[styles.forgotText, { color: linkColor }]}>Forgot password?</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.buttonWrap, isLoading && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={isLoading}
            activeOpacity={0.85}
          >
            <View style={[styles.button, { backgroundColor: theme.primary }]}>
              {isLoading ? (
                <ActivityIndicator color={theme.onPrimary} size="small" />
              ) : (
                <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Sign in</Text>
              )}
            </View>
          </TouchableOpacity>
        </View>

        <Text style={styles.hint}>
          First time? Check your email for an activation link from your gym.
        </Text>

        <View style={styles.powered}>
          <PoweredByFitOps />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xxl + SPACING.lg,
    paddingBottom: SPACING.xxl,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    alignSelf: 'flex-start',
    minHeight: 44,
    marginBottom: SPACING.xl,
  },
  powered: {
    marginTop: 'auto',
    paddingTop: SPACING.xl,
  },
  backText: {
    fontSize: 14,
    ...FONT.medium,
  },
  header: {
    alignItems: 'center',
    marginBottom: SPACING.xl,
    gap: SPACING.sm,
  },
  gymNameTitle: {
    fontSize: 24,
    ...FONT.bold,
    color: COLORS.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    ...FONT.regular,
  },
  errorBox: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  errorText: {
    color: COLORS.error,
    fontSize: 13,
    ...FONT.regular,
  },
  form: {
    gap: SPACING.md,
  },
  field: {
    gap: SPACING.xs,
  },
  label: {
    fontSize: 13,
    color: COLORS.textSecondary,
    ...FONT.medium,
  },
  input: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACING.md,
    paddingVertical: 13,
    color: COLORS.text,
    fontSize: 15,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  showHide: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 8,
  },
  showHideText: {
    fontSize: 13,
    ...FONT.medium,
  },
  forgot: {
    alignSelf: 'flex-end',
  },
  forgotText: {
    fontSize: 13,
    ...FONT.medium,
  },
  buttonWrap: {
    borderRadius: RADIUS.button,
    overflow: 'hidden',
    marginTop: SPACING.sm,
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
  hint: {
    marginTop: SPACING.xl,
    textAlign: 'center',
    color: COLORS.textMuted,
    fontSize: 13,
    ...FONT.regular,
  },
});
