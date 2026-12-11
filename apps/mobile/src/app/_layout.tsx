import React, { useEffect, useState } from 'react';
import { Stack, useRootNavigationState, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, Pressable } from 'react-native';
import { Text } from '../components/Text';
import { useFonts } from 'expo-font';
import {
  Manrope_500Medium,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from '@expo-google-fonts/inter';
import { JetBrainsMono_400Regular, JetBrainsMono_600SemiBold } from '@expo-google-fonts/jetbrains-mono';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { WorkoutProvider } from '../context/WorkoutContext';
import { ActiveWorkoutProvider } from '../context/ActiveWorkoutContext';
import { AppSplash } from '../components/AppSplash';
import { AppLoader } from '../components/AppLoader';
import { ToastProvider } from '../components/ui';
import { BRAND, COLORS } from '../constants/theme';
import { queryClient, subscribeAppStateToFocusManager } from '../lib/query-client';
import { handleLaunchNotificationResponse, subscribeToNotificationTaps } from '../services/push.service';
import { ENV_PROBLEMS } from '../constants/env';
import { ConfigErrorScreen } from '../components/ConfigErrorScreen';
import { startErrorReporting } from '../lib/error-reporting';

// Before the first render, so crashes during startup are reported too (no-op without a DSN).
startErrorReporting();

function RootNavigator() {
  const { isLoading, subscriptionLocked, signOut } = useAuth();
  const { theme } = useTheme();

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <AppLoader />
      </View>
    );
  }

  if (subscriptionLocked) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={{ color: COLORS.text, fontSize: 18, fontWeight: '700', marginBottom: 8, textAlign: 'center' }}>
          Subscription inactive
        </Text>
        <Text style={{ color: COLORS.textSecondary, fontSize: 14, textAlign: 'center', marginBottom: 24 }}>
          This gym&apos;s subscription is currently inactive. Please contact your gym owner to
          resolve billing before continuing.
        </Text>
        <Pressable onPress={signOut} style={{ paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border }}>
          <Text style={{ color: COLORS.textSecondary, fontSize: 14 }}>Sign out</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(member)" />
    </Stack>
  );
}

/** Dark text on the member app's light mode; light text everywhere else (dark mode, the staff app and sign-in). */
function ThemedStatusBar() {
  const { theme } = useTheme();
  const segments = useSegments();
  // The staff app and the sign-in screens are always dark.
  const light = theme.colorScheme === 'light' && segments[0] !== '(staff)' && segments[0] !== '(auth)';
  return <StatusBar style={light ? 'dark' : 'light'} />;
}

export default function RootLayout() {
  // A release build without its API or landing URL stops here instead of calling localhost.
  if (ENV_PROBLEMS.length > 0) return <ConfigErrorScreen problems={ENV_PROBLEMS} />;
  return <App />;
}

function App() {
  const [fontsLoaded] = useFonts({
    Manrope_500Medium,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    JetBrainsMono_400Regular,
    JetBrainsMono_600SemiBold,
  });
  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => subscribeAppStateToFocusManager(), []);
  useEffect(() => subscribeToNotificationTaps(), []);
  // A tap that launched the app is handled once the root navigator exists, so its navigation isn't lost.
  const navigatorKey = useRootNavigationState()?.key;
  useEffect(() => {
    if (navigatorKey) handleLaunchNotificationResponse();
  }, [navigatorKey]);

  if (!fontsLoaded) {
    return (
      // Plain Navy while fonts load: it continues the native splash until the animated one starts.
      <View style={{ flex: 1, backgroundColor: BRAND.navy }} />
    );
  }

  if (!splashDone) {
    return (
      <SafeAreaProvider>
        <ThemeProvider>
          <StatusBar style="light" />
          <AppSplash onDone={() => setSplashDone(true)} />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  }

  // Toasts sit outside the sheet provider so they show above an open sheet.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <AuthProvider>
              <WorkoutProvider>
                <ActiveWorkoutProvider>
                  <ToastProvider>
                    <BottomSheetModalProvider>
                      <ThemedStatusBar />
                      <RootNavigator />
                    </BottomSheetModalProvider>
                  </ToastProvider>
                </ActiveWorkoutProvider>
              </WorkoutProvider>
            </AuthProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
