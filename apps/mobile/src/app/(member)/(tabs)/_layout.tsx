import { Tabs } from 'expo-router';
import { NewBadgeCelebration } from '../../../components/badges/NewBadgeCelebration';
import { DockTabBar } from '../../../components/navigation/DockTabBar';
import { useTheme } from '../../../context/ThemeContext';
import { useMyCheckIns } from '../../../hooks/members';
import { Icon, type IconName } from '../../../components/ui';

/** Outline glyph; the active tab gets the filled one. */
function icon(name: IconName) {
  return function TabIcon({ focused, color }: { focused: boolean; color: string }) {
    return <Icon name={name} size={24} color={color} filled={focused} />;
  };
}

/** The five member tabs. Everything else in (member) is a stack screen pushed over them. */
export default function MemberTabsLayout() {
  const { theme } = useTheme();
  // Same query (and limit) as Home and Check In, so this costs no extra request.
  const latest = useMyCheckIns(7).data?.[0];
  const checkedIn = latest !== undefined && latest.checkedOutAt === null;

  return (
    <>
      <Tabs tabBar={(props) => <DockTabBar {...props} />} screenOptions={{ headerShown: false }}>
        <Tabs.Screen name="dashboard" options={{ title: 'Home', tabBarIcon: icon('home') }} />
        <Tabs.Screen name="train" options={{ title: 'Train', tabBarIcon: icon('barbell') }} />
        <Tabs.Screen
          name="checkin"
          options={{
            title: 'Check in',
            tabBarIcon: icon('qr-code'),
            // Green dot while the member is checked in.
            tabBarBadge: checkedIn ? '' : undefined,
            tabBarBadgeStyle: { backgroundColor: theme.colors.success },
            tabBarAccessibilityLabel: checkedIn ? 'Check in, checked in now' : 'Check in',
          }}
        />
        <Tabs.Screen name="chat" options={{ title: 'Chat', tabBarIcon: icon('chatbubbles') }} />
        <Tabs.Screen name="profile" options={{ title: 'Me', tabBarIcon: icon('person') }} />
      </Tabs>
      {/* Here rather than on one tab, so a badge earned elsewhere shows on whichever tab the member returns to. */}
      <NewBadgeCelebration />
    </>
  );
}
