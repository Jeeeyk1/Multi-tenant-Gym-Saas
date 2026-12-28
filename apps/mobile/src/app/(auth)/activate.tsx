import React, { useState, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView, type TextInput as RNTextInput } from 'react-native';
import { useScrollFieldIntoView } from '../../hooks/use-scroll-field-into-view';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { useRouter, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authService } from '../../services/auth.service';
import { activationErrorMessage } from '../../lib/auth-errors';
import { PASSWORD_MAX_BYTES, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, utf8ByteLength } from '../../constants/password-rules';
import { useTheme } from '../../context/ThemeContext';
import { readableAccent } from '../../theme/accent';
import { Icon } from '../../components/ui';
import { COLORS, SPACING, RADIUS, FONT } from '../../constants/theme';

export default function ActivateScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  // Sign-in screens are always dark, so the link colour is checked against the dark background, not the member's mode.
  const linkColor = readableAccent(theme.primary, [COLORS.background]);
  const { token } = useLocalSearchParams<{ token: string }>();
  const { scrollRef, onScroll, scrollEventThrottle, scrollFieldIntoView } = useScrollFieldIntoView();
  const passwordFieldRef = useRef<View>(null);
  const confirmFieldRef = useRef<View>(null);
  const confirmRef = useRef<RNTextInput>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleActivate = async () => {
    if (!token) {
      setError('Activation token is missing. Please use the link from your email.');
      return;
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
      return;
    }
    if (password.length > PASSWORD_MAX_LENGTH) {
      setError(`Password must be at most ${PASSWORD_MAX_LENGTH} characters.`);
      return;
    }
    if (utf8ByteLength(password) > PASSWORD_MAX_BYTES) {
      setError('Password is too long. Use fewer characters, or fewer accented letters and emoji.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      await authService.activate(token, password);
      setDone(true);
    } catch (err: unknown) {
      setError(activationErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  // Activation doesn't tell the app the gym, so without a code from an earlier visit, ask for it first.
  const goToSignIn = async () => {
    const gymCode = await AsyncStorage.getItem('pending_gym_code').catch(() => null);
    router.replace(gymCode ? '/(auth)/login' : '/(auth)/entry');
  };

  if (done) {
    return (
      <View style={styles.doneContainer}>
        <Icon name="checkmark-circle" size={48} color={COLORS.success} />
        <Text style={styles.doneTitle}>Account activated!</Text>
        <Text style={styles.doneText}>You can now sign in with your new password.</Text>
        <TouchableOpacity
          style={[styles.buttonWrap, styles.doneButton]}
          onPress={goToSignIn}
          activeOpacity={0.85}
        >
          <View style={[styles.button, { backgroundColor: theme.primary }]}>
            <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Sign in</Text>
          </View>
        </TouchableOpacity>
      </View>
    );
  }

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
        <Text style={styles.title}>Set your password</Text>
        <Text style={styles.subtitle}>Create a password to activate your account</Text>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.form}>
          <View ref={passwordFieldRef} style={styles.field}>
            <Text style={styles.label}>New password</Text>
            <TextInput
              style={styles.input}
              placeholder={`${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters`}
              placeholderTextColor={COLORS.textMuted}
              value={password}
              onChangeText={(t) => { setPassword(t); setError(null); }}
              secureTextEntry
              returnKeyType="next"
              // "next" moves to Confirm password with the keyboard still open.
              submitBehavior="submit"
              onSubmitEditing={() => confirmRef.current?.focus()}
              onFocus={() => scrollFieldIntoView(passwordFieldRef.current)}
            />
          </View>

          <View ref={confirmFieldRef} style={styles.field}>
            <Text style={styles.label}>Confirm password</Text>
            <TextInput
              ref={confirmRef}
              style={styles.input}
              placeholder="Repeat your password"
              placeholderTextColor={COLORS.textMuted}
              value={confirm}
              onChangeText={(t) => { setConfirm(t); setError(null); }}
              secureTextEntry
              returnKeyType="go"
              onSubmitEditing={handleActivate}
              onFocus={() => scrollFieldIntoView(confirmFieldRef.current)}
            />
          </View>

          <TouchableOpacity
            style={[styles.buttonWrap, isLoading && styles.buttonDisabled]}
            onPress={handleActivate}
            disabled={isLoading}
            activeOpacity={0.85}
          >
            <View style={[styles.button, { backgroundColor: theme.primary }]}>
              {isLoading ? (
                <ActivityIndicator color={theme.onPrimary} size="small" />
              ) : (
                <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Activate account</Text>
              )}
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.signInLink}
            onPress={goToSignIn}
            accessibilityRole="link"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={[styles.signInLinkText, { color: linkColor }]}>Already activated? Sign in</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xxl + SPACING.xl,
    paddingBottom: SPACING.xxl,
  },
  // The Text component's default line height (24) clips larger sizes, so each sets its own.
  title: { fontSize: 28, ...FONT.bold, color: COLORS.text, marginBottom: 6 },
  subtitle: { fontSize: 14, color: COLORS.textSecondary, marginBottom: SPACING.xl },
  errorBox: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  errorText: { color: COLORS.error, fontSize: 13, ...FONT.regular },
  form: { gap: SPACING.md },
  field: { gap: SPACING.xs },
  label: { fontSize: 13, color: COLORS.textSecondary, ...FONT.medium },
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
  buttonWrap: {
    borderRadius: RADIUS.button,
    overflow: 'hidden',
    marginTop: SPACING.sm,
  },
  buttonDisabled: { opacity: 0.5 },
  doneButton: { alignSelf: 'stretch' },
  signInLink: { alignSelf: 'center', marginTop: SPACING.sm },
  signInLinkText: { fontSize: 14, ...FONT.medium },
  button: {
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 16, ...FONT.semibold },
  doneContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  doneTitle: { fontSize: 24, ...FONT.bold, color: COLORS.text },
  doneText: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center' },
});
