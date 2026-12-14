import '../src/global.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { BudgetSync } from '@/features/budgets/BudgetSync';
import { FocusSync } from '@/features/focus/FocusSync';
import { GoogleSync } from '@/features/google/GoogleSync';
import { LaunchGate } from '@/features/launch/LaunchGate';
import { holdSplash } from '@/features/launch/splash';
import { ReminderSync } from '@/features/notifications/ReminderSync';
import { ShareSync } from '@/features/share/ShareSync';
import { TrashSync } from '@/features/trash/TrashSync';
import { AuthProvider, useAuth } from '@/lib/auth';
import { queryClient } from '@/lib/queryClient';
import { FontsProvider } from '@/theme/fonts';
import { color } from '@/theme/theme';

// Here, not in a component: it must run before the first render.
holdSplash();

// What the navigator paints between screens, so nothing ever flashes white.
const NAVIGATION_THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: color.gold,
    background: color.base,
    card: color.base,
    text: color.text,
    border: color.border,
  },
};

export default function RootLayout() {
  return (
    // Swipes (a note card) only work under this.
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          {/* Draws nothing: keeps the phone's reminders in step with the saved tasks. */}
          <ReminderSync />
          {/* Draws nothing: gives the budget alerts. */}
          <BudgetSync />
          {/* Draws nothing: removes for good what was deleted over 30 days ago. */}
          <TrashSync />
          {/* Draws nothing: records a focus session that ended while the app was away. */}
          <FocusSync />
          {/* Draws nothing: picks up Google and reads new mail into suggestions, when switched on. */}
          <GoogleSync />
          <FontsProvider>
            <ThemeProvider value={NAVIGATION_THEME}>
              {/* The app is dark only, so the status bar icons stay light. */}
              <StatusBar style="light" />
              <LaunchGate>
                <RootNavigator />
              </LaunchGate>
            </ThemeProvider>
          </FontsProvider>
        </AuthProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: color.base } });

function RootNavigator() {
  // The gate draws this once the session has been read, or has stopped waiting for it: then the
  // app opens on sign-in, and moves to Home by itself if a session turns up.
  const signedIn = useAuth().status === 'signedIn';

  // Any route not listed under a guard is open to everyone, so new signed-in screens
  // belong inside (tabs) or more.
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.base }, animation: 'fade' }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="more" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)/sign-in" />
        </Stack.Protected>
      </Stack>
      {/* Text or a link shared from another app becomes a suggestion card, once signed in. */}
      {signedIn && <ShareSync />}
    </>
  );
}
