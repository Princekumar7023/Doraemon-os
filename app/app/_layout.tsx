import '../src/global.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { Skeleton } from '@/components/ui/Skeleton';
import { AuthProvider, useAuth } from '@/lib/auth';
import { queryClient } from '@/lib/queryClient';
import { FontsProvider } from '@/theme/fonts';
import { color, space } from '@/theme/theme';

// What the navigator paints between screens, so nothing ever flashes white.
const NAVIGATION_THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: color.yellow,
    background: color.base,
    card: color.base,
    text: color.text,
    border: color.divider,
  },
};

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <FontsProvider>
          <ThemeProvider value={NAVIGATION_THEME}>
            {/* The app is dark only, so the status bar icons stay light. */}
            <StatusBar style="light" />
            <RootNavigator />
          </ThemeProvider>
        </FontsProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function RootNavigator() {
  const { status } = useAuth();

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: color.base, justifyContent: 'center', padding: space.xl }}>
        <Skeleton rows={3} />
      </View>
    );
  }

  // Any route not listed under a guard is open to everyone, so new signed-in screens
  // belong inside (tabs) or more.
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.base }, animation: 'fade' }}>
      <Stack.Protected guard={status === 'signedIn'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="more" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="(auth)/sign-in" />
      </Stack.Protected>
    </Stack>
  );
}
