import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { GoalsForm } from '@/features/settings/GoalsForm';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme/theme';

export default function SettingsScreen() {
  const { session, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();
  const userId = session?.user?.id;

  return (
    <Screen topInset={false}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView
          contentContainerStyle={[styles.body, { paddingBottom: space.xl + insets.bottom }]}
          keyboardShouldPersistTaps="handled">
          {userId && <GoalsForm userId={userId} />}
          <View style={styles.account}>
            <AppText variant="caption" tone="text2">
              Signed in as
            </AppText>
            <AppText variant="strong" style={styles.email}>
              {session?.user?.email}
            </AppText>
            <Button
              testID="sign-out"
              variant="ghost"
              label={busy ? 'Signing out…' : 'Sign out'}
              busy={busy}
              onPress={() => {
                setBusy(true);
                signOut();
              }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { padding: space.xl },
  account: { marginTop: space.xxl },
  email: { marginBottom: space.xxl },
});
