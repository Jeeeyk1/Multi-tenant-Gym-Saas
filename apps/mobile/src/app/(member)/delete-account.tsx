import { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { TextInput } from '../../components/TextInput';
import { useRouter } from 'expo-router';
import { Text } from '../../components/Text';
import { Button, Icon, ScreenHeader, useToast } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { memberService } from '../../services/member.service';
import type { ApiErrorFields } from '../../services/api';
import { ClientErrorCode, DeleteAccountErrorCode } from '../../constants/enums';
import { FONT, RADIUS, SPACING, type ColorPalette } from '../../constants/theme';

// What the API's delete-my-account use case removes and keeps.
const DELETED = [
  'Your profile, body measurements and health details',
  'Weight, meal and nutrition logs, and their photos',
  'Workouts, saved workouts, AI plans, PRs and badges',
  'Your messages in this gym’s chat',
];
const KEPT = 'Your gym keeps its renewal, payment and check-in records, without your name.';

/**
 * A member deletes their own account (App Store / Play requirement). The API asks for the
 * password, so a borrowed phone can't do it. Only the member side goes: a staff login stays.
 */
export default function DeleteAccountScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user, gymInfo, isStaff, signOut } = useAuth();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C), [C]);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading'>('idle');

  const keptHeading = gymInfo ? `What ${gymInfo.gymName} keeps` : 'What your gym keeps';

  async function finish(message: string) {
    toast.show(message);
    try {
      await signOut();
    } finally {
      router.replace('/(auth)/entry');
    }
  }

  async function deleteAccount() {
    if (!user) return;
    setStatus('loading');
    setError(null);
    try {
      const { loginDeleted } = await memberService.deleteMyAccount(user.gymId, password);
      await finish(loginDeleted ? 'Your account was deleted' : 'Your member account was deleted. Your staff login still works.');
    } catch (err: unknown) {
      const e = err as ApiErrorFields;
      // A timeout doesn't mean it failed: the delete may have gone through after the app stopped waiting.
      if (e.code === ClientErrorCode.REQUEST_TIMEOUT) {
        const outcome = await memberService.checkMyAccountDeleted(user.gymId);
        // Whether a staff login stays isn't known here, so the wording covers both.
        if (outcome === 'deleted') return finish('Your member account was deleted');
        if (outcome === 'signed-out') return finish('Sign in again to check whether your account was deleted');
      }
      setStatus('idle');
      if (e.code === DeleteAccountErrorCode.INVALID_PASSWORD) setError('That password isn’t right.');
      else if (e.statusCode === 429) setError('Too many attempts. Try again in a few minutes.');
      else if (e.code === DeleteAccountErrorCode.MEMBER_NOT_FOUND) await finish('This member account was already deleted');
      else setError('Could not delete your account. Check your connection and try again.');
    }
  }

  function confirm() {
    if (!password) {
      setError('Enter your password to continue.');
      return;
    }
    Alert.alert('Delete your account?', 'This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: deleteAccount },
    ]);
  }

  return (
    <View style={styles.root}>
      <ScreenHeader title="Delete account" onBack={() => router.back()} />
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.heading}>What gets deleted</Text>
            {DELETED.map((line) => (
              <View key={line} style={styles.bulletRow}>
                <Icon name="close-circle-outline" size={20} color={C.error} />
                <Text style={styles.body}>{line}</Text>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>{keptHeading}</Text>
            <Text style={styles.body}>{KEPT}</Text>
            {isStaff ? (
              <Text style={styles.body}>
                You also work at this gym. Only your member account is deleted; your staff login stays until the owner
                removes it.
              </Text>
            ) : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>Enter your password</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={(t) => { setPassword(t); setError(null); }}
              placeholder="Password"
              placeholderTextColor={C.textMuted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={confirm}
              accessibilityLabel="Password"
              editable={status === 'idle'}
            />
            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
          </View>

          <Button label="Delete account" variant="danger" onPress={confirm} status={status} testID="delete-account-submit" />
          <Button label="Cancel" variant="ghost" onPress={() => router.back()} disabled={status === 'loading'} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function makeStyles(C: ColorPalette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.background },
    content: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.xxl, gap: SPACING.md },
    card: {
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    heading: { color: C.text, fontSize: 16, ...FONT.semibold },
    body: { color: C.textSecondary, fontSize: 14, lineHeight: 20, flexShrink: 1 },
    bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
    input: {
      color: C.text,
      fontSize: 15,
      backgroundColor: C.background,
      borderRadius: RADIUS.control,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: SPACING.md,
      paddingVertical: 12,
    },
    error: { color: C.error, fontSize: 13 },
  });
}
