import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme/theme';

export default function SettingsScreen() {
  const { session, signOut } = useAuth();
  const [busy, setBusy] = useState(false);

  return (
    <Screen topInset={false}>
      <View style={styles.body}>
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.xl },
  email: { marginBottom: space.xxl },
});
