import { Redirect, Stack, usePathname, type Href } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

/**
 * Member URLs that the staff app also has. A link or push to one (e.g. /chat) resolves to the member screen,
 * so a staff-only account is sent to the staff screen of the same name instead.
 */
const STAFF_SCREEN_FOR: Record<string, Href> = {
  '/chat': '/(staff)/chat',
  '/leaderboard': '/(staff)/leaderboard',
  '/badges': '/(staff)/badges',
  '/announcements': '/(staff)/(tabs)/announcements',
};
const STAFF_HOME: Href = '/(staff)/(tabs)/dashboard';

/**
 * Member area: the tab bar lives in (tabs); detail screens are pushed on this stack so they
 * slide in, support swipe-back, and `router.back()` returns to where the member came from.
 */
export default function MemberLayout() {
  const { isAuthenticated, isLoading, isStaff, isAlsoMember } = useAuth();
  const { theme } = useTheme();
  const pathname = usePathname();

  if (!isLoading && !isAuthenticated) {
    return <Redirect href="/(auth)/entry" />;
  }

  // Staff without a membership here have no member app: its screens would only fail to load.
  if (!isLoading && isStaff && !isAlsoMember) {
    return <Redirect href={STAFF_SCREEN_FOR[pathname] ?? STAFF_HOME} />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
        // Screens that show the native header get a bare chevron, not the previous route's name ("(tabs)").
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      {/* Its title is what the next screen's back button is called (VoiceOver read "(tabs)"). */}
      <Stack.Screen name="(tabs)" options={{ title: 'Back' }} />
    </Stack>
  );
}
