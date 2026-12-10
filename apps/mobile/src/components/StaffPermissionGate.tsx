import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { StaffHeader } from './StaffHeader';
import { useAuth } from '../context/AuthContext';
import type { Permission } from '../constants/enums';
import { STAFF_COLORS as COLORS, SPACING, RADIUS, FONT } from '../constants/theme';

const DASHBOARD = '/(staff)/(tabs)/dashboard';

/** Shown instead of a staff screen the signed-in role can't use, e.g. when it was opened by a link. */
function StaffNoAccess({ title }: { title: string }) {
  const router = useRouter();
  // A link can open the screen with nothing behind it to go back to.
  const leave = () => (router.canGoBack() ? router.back() : router.replace(DASHBOARD));

  return (
    <View style={styles.container}>
      <StaffHeader title={title} onBack={leave} borderBottom />
      <View style={styles.body}>
        <Ionicons
          name="lock-closed-outline"
          size={40}
          color={COLORS.textMuted}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
        <Text style={styles.heading}>Not available for your role</Text>
        <Text style={styles.text}>Ask the gym owner if you need access.</Text>
        <TouchableOpacity
          style={[styles.button, { backgroundColor: COLORS.primary }]}
          onPress={() => router.replace(DASHBOARD)}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Go to dashboard</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/**
 * Guards a staff stack screen by permission. The More menu already hides tools a role can't use, but a link or
 * typed URL still reaches the screen; without the permission it shows a plain no-access state instead, and the
 * screen itself (and its queries) never runs. The API still checks every request.
 */
export function withStaffPermission(permission: Permission, title: string, Screen: React.ComponentType) {
  function GuardedScreen() {
    const { can } = useAuth();
    return can(permission) ? <Screen /> : <StaffNoAccess title={title} />;
  }
  GuardedScreen.displayName = `withStaffPermission(${Screen.displayName ?? Screen.name})`;
  return GuardedScreen;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl, gap: SPACING.sm },
  heading: { fontSize: 17, color: COLORS.text, ...FONT.semibold, marginTop: SPACING.sm, textAlign: 'center' },
  text: { fontSize: 14, color: COLORS.textSecondary, ...FONT.regular, textAlign: 'center' },
  button: {
    marginTop: SPACING.lg,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACING.xl,
    paddingVertical: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  buttonText: { fontSize: 15, color: COLORS.onPrimary, ...FONT.semibold },
});
