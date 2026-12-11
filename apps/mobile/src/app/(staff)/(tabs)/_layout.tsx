import { Tabs } from 'expo-router';
import { STAFF_COLORS as COLORS } from '../../../constants/theme';
import { DockTabBar, type DockPalette } from '../../../components/navigation/DockTabBar';
import { useAuth } from '../../../context/AuthContext';
import { Permission } from '../../../constants/enums';
import { Icon, type IconName } from '../../../components/ui';

/** Outline glyph; the active tab gets the filled one. */
function icon(name: IconName) {
  return function TabIcon({ focused, color }: { focused: boolean; color: string }) {
    return <Icon name={name} size={24} color={color} filled={focused} />;
  };
}

/** Staff use fixed FitOps colours, never the gym's theme. */
const STAFF_DOCK: DockPalette = {
  background: COLORS.background,
  surface: COLORS.surface,
  border: COLORS.border,
  accent: COLORS.primary,
  accentMuted: `${COLORS.primary}26`,
  label: COLORS.primary,
  inactive: COLORS.textMuted,
  badge: COLORS.error,
};

/** The five staff tabs. Detail screens live on the (staff) stack above them. */
export default function StaffTabsLayout() {
  const { can } = useAuth();

  return (
    <Tabs tabBar={(props) => <DockTabBar {...props} palette={STAFF_DOCK} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Home',
          tabBarIcon: icon('home'),
        }}
      />
      <Tabs.Screen
        name="checkins"
        options={{
          // Gyms are set up differently: a tab only shows when the person's role can use it.
          href: can(Permission.CHECKINS_VIEW) ? undefined : null,
          title: 'Check-ins',
          tabBarIcon: icon('checkmark-circle'),
        }}
      />
      <Tabs.Screen
        name="members"
        options={{
          href: can(Permission.MEMBERS_VIEW) ? undefined : null,
          title: 'Members',
          tabBarIcon: icon('people'),
        }}
      />
      <Tabs.Screen
        name="announcements"
        options={{
          title: 'Announce',
          tabBarIcon: icon('megaphone'),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarIcon: icon('menu'),
        }}
      />
    </Tabs>
  );
}
