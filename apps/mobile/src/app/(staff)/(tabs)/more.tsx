import React from 'react';
import { View, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Text } from '../../../components/Text';
import { AVATAR_INITIALS_MAX_FONT_SCALE } from '../../../theme/typography';
import { useRouter } from 'expo-router';
import { useAuth } from '../../../context/AuthContext';
import { StaffHeader } from '../../../components/StaffHeader';
import { STAFF_COLORS as COLORS, SPACING, RADIUS, FONT, STAFF_SURFACE_RAISED } from '../../../constants/theme';
import { setPreferredView } from '../../../lib/preferred-view';
import { MEMBER_ROLE, Permission } from '../../../constants/enums';
import { Icon, type IconName } from '../../../components/ui';


function formatRole(role: string): string {
  return role.charAt(0) + role.slice(1).toLowerCase().replace(/_/g, ' ');
}

function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

export default function MoreScreen() {
  const router = useRouter();
  const { user, gymInfo, signOut, isAlsoMember, can } = useAuth();

  async function switchToMemberView() {
    await setPreferredView('member');
    // Through the launch screen, so onboarding still runs for a member who hasn't done it.
    router.replace('/');
  }

  const staffRoles = user?.roles.filter((r) => r !== MEMBER_ROLE) ?? [];
  const firstName = user?.fullName?.split(' ')[0] || 'Staff';
  const initials = user?.fullName ? getInitials(user.fullName) : '??';
  const gymLabel = gymInfo?.gymName || gymInfo?.gymCode || '—';

  const allTools: { label: string; icon: IconName; route: string; permission?: Permission }[] = [
    // The gym's payment history: the API needs members.details for it.
    { label: 'Renewals', icon: 'refresh-outline', route: '/(staff)/renewals', permission: Permission.MEMBERS_DETAILS },
    { label: 'Chat', icon: 'chatbubbles-outline', route: '/(staff)/chat', permission: Permission.CHAT_MANAGE },
    { label: 'Badges', icon: 'ribbon-outline', route: '/(staff)/badges', permission: Permission.BADGES_AWARD },
    { label: 'Plans', icon: 'pricetags-outline', route: '/(staff)/plans', permission: Permission.PLANS_VIEW },
    { label: 'Leaderboard', icon: 'trophy-outline', route: '/(staff)/leaderboard' },
    { label: 'AI assistant', icon: 'sparkles-outline', route: '/(staff)/insights', permission: Permission.INSIGHTS_QUERY },
  ];
  const tools = allTools.filter((t) => !t.permission || can(t.permission));

  return (
    <View style={styles.container}>
      <StaffHeader title="More" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* Profile card */}
      <View style={styles.profileCard}>
        <View style={[styles.avatar, { borderColor: COLORS.primary }]}>
          <Text maxFontSizeMultiplier={AVATAR_INITIALS_MAX_FONT_SCALE} style={[styles.avatarText, { color: COLORS.primary }]}>{initials}</Text>
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.profileName}>{user?.fullName || firstName}</Text>
          {user?.email ? <Text style={styles.profileEmail}>{user.email}</Text> : null}
          <View style={styles.rolesRow}>
            {staffRoles.map((role) => (
              <View key={role} style={styles.roleBadge}>
                <Text style={styles.roleBadgeText}>{formatRole(role)}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* Tools */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Tools</Text>
        {tools.map((tool, index) => (
          <TouchableOpacity
            key={tool.route}
            style={[styles.navRow, index < tools.length - 1 && styles.navRowBorder]}
            onPress={() => router.push(tool.route as never)}
            activeOpacity={0.7}
            // Read as the label alone, not the icon and chevron glyphs.
            accessibilityRole="button"
            accessibilityLabel={tool.label}
          >
            <Icon name={tool.icon} size={20} color={COLORS.textMuted} />
            <Text style={styles.navLabel}>{tool.label}</Text>
            <Icon name="chevron-forward" size={16} color={COLORS.border} />
          </TouchableOpacity>
        ))}
      </View>

      {/* Gym */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Signed in to</Text>
        <View style={[styles.infoRow, { borderBottomWidth: 0 }]} accessible accessibilityLabel={`Gym, ${gymLabel}`}>
          <Icon name="fitness-outline" size={20} color={COLORS.textMuted} />
          <Text style={styles.infoLabel}>Gym</Text>
          <Text style={styles.infoValue} numberOfLines={1} expandAtLargeText>{gymLabel}</Text>
        </View>
      </View>

      {isAlsoMember && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Your membership</Text>
          <TouchableOpacity
            style={styles.navRow}
            onPress={switchToMemberView}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Switch to member view"
            accessibilityHint="Opens the member app: your workouts, check-in and membership"
          >
            <Icon name="swap-horizontal-outline" size={20} color={COLORS.textMuted} />
            <Text style={styles.navLabel}>Switch to member view</Text>
            <Icon name="chevron-forward" size={16} color={COLORS.border} />
          </TouchableOpacity>
        </View>
      )}

      {/* Logout */}
      <TouchableOpacity
        style={styles.logoutBtn}
        onPress={signOut}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel="Sign out"
      >
        <Icon name="log-out-outline" size={20} color={COLORS.error} />
        <Text style={styles.logoutText}>Sign out</Text>
      </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.xxl },

  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
    gap: SPACING.md,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.background,
    borderWidth: 2,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    color: COLORS.primary,
    ...FONT.bold,
  },
  profileInfo: { flex: 1, gap: 3 },
  profileName: { fontSize: 16, color: COLORS.text, ...FONT.semibold },
  profileEmail: { fontSize: 13, color: COLORS.textMuted, ...FONT.regular },
  rolesRow: { flexDirection: 'row', gap: SPACING.xs, marginTop: 4, flexWrap: 'wrap' },
  roleBadge: {
    backgroundColor: STAFF_SURFACE_RAISED,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  roleBadgeText: { fontSize: 11, color: COLORS.textSecondary, ...FONT.semibold },

  section: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.lg,
    overflow: 'hidden',
  },
  sectionLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    ...FONT.semibold,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
  },
  navRowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  navLabel: { flex: 1, fontSize: 14, color: COLORS.text, ...FONT.medium },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  infoLabel: { flex: 1, fontSize: 14, color: COLORS.textSecondary, ...FONT.regular },
  infoValue: { fontSize: 13, color: COLORS.textMuted, ...FONT.regular, maxWidth: 180 },

  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.control,
    paddingVertical: 14,
  },
  logoutText: { fontSize: 15, color: COLORS.error, ...FONT.semibold },
});
