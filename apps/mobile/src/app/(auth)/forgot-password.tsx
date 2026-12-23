import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { TextInput } from '../../components/TextInput';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text } from '../../components/Text';
import { Button, Icon } from '../../components/ui';
import { authService } from '../../services/auth.service';
import { useTheme } from '../../context/ThemeContext';
import { readableAccent } from '../../theme/accent';
import { COLORS, SPACING, RADIUS, FONT } from '../../constants/theme';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Asks the API to email a password reset link. The API answers the same way whether or not the
 * email has an account, so the confirmation never says which. The reset itself happens on the
 * web page the email links to.
 */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  // Sign-in screens are always dark, so the link colour is checked against the dark background, not the member's mode.
  const linkColor = readableAccent(theme.primary, [COLORS.background]);
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const handleSubmit = async () => {
    const value = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(value)) {
      setError('Enter the email you sign in with.');
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      await authService.requestPasswordReset(value);
      setSentTo(value);
    } catch (err: unknown) {
      const e = err as { statusCode?: number };
      setError(
        e.statusCode === 429
          ? 'Too many attempts. Wait a minute and try again.'
          : 'Could not send the link. Check your connection and try again.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back to sign in">
          <Icon name="chevron-back" size={16} color={linkColor} />
          <Text style={[styles.backText, { color: linkColor }]}>Back to sign in</Text>
        </TouchableOpacity>

        {sentTo ? (
          <View style={styles.header} accessibilityLiveRegion="polite">
            <Icon name="mail-outline" size={48} color={linkColor} />
            <Text style={styles.title} accessibilityRole="header">Check your email</Text>
            <Text style={styles.subtitle}>
              If an account exists for {sentTo}, we&apos;ve sent a link to reset your password. It expires in 1 hour.
            </Text>
            <Text style={styles.subtitle}>
              Open the link, choose a new password, then come back here to sign in.
            </Text>
            <View style={styles.actions}>
              <Button label="Back to sign in" onPress={() => router.back()} />
              <Button label="Use a different email" variant="ghost" onPress={() => setSentTo(null)} />
            </View>
          </View>
        ) : (
          <>
            <View style={styles.header}>
              <Text style={styles.title} accessibilityRole="header">Reset your password</Text>
              <Text style={styles.subtitle}>
                Enter the email you sign in with. We&apos;ll send you a link to choose a new password.
              </Text>
            </View>

            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <View style={styles.form}>
              <View style={styles.field}>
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
                  autoComplete="email"
                  textContentType="emailAddress"
                  returnKeyType="send"
                  onSubmitEditing={handleSubmit}
                  accessibilityLabel="Email"
                />
              </View>
              <Button label="Send reset link" onPress={handleSubmit} status={isLoading ? 'loading' : 'idle'} />
            </View>
          </>
        )}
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
  backText: {
    fontSize: 14,
    ...FONT.medium,
  },
  header: {
    alignItems: 'center',
    marginBottom: SPACING.xl,
    gap: SPACING.sm,
  },
  title: {
    fontSize: 24,
    ...FONT.bold,
    color: COLORS.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    ...FONT.regular,
  },
  actions: {
    alignSelf: 'stretch',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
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
});
