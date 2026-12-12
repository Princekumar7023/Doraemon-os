import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useAuth } from '@/lib/auth';

export default function SettingsScreen() {
  const { session, signOut } = useAuth();
  const [busy, setBusy] = useState(false);

  return (
    <View className="flex-1 bg-white px-5 py-4">
      <Text className="mb-1 text-sm text-slate-500">Signed in as</Text>
      <Text className="mb-6 text-base text-slate-900">{session?.user?.email}</Text>
      <Pressable
        testID="sign-out"
        accessibilityRole="button"
        disabled={busy}
        onPress={() => {
          setBusy(true);
          signOut();
        }}
        className={`items-center rounded-lg border border-red-600 py-3 ${busy ? 'opacity-50' : ''}`}>
        <Text className="text-base font-semibold text-red-600">{busy ? 'Signing out…' : 'Sign out'}</Text>
      </Pressable>
    </View>
  );
}
