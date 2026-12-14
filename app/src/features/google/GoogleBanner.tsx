/** The calm "Google se dobara jodo" line, only where Mail and Calendar are used. */
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { space } from '@/theme/theme';

import { EXPIRED_TEXT, useGoogle } from './connection';

export function GoogleBanner() {
  const google = useGoogle();
  const router = useRouter();
  if (google.status !== 'expired') return null;
  return (
    <View testID="google-reconnect" style={styles.box}>
      <Banner tone="warning" flush alert={false}>
        {EXPIRED_TEXT}
      </Banner>
      <Button variant="ghost" testID="google-reconnect-open" label="Settings mein jodo" onPress={() => router.push('/more/settings')} />
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: space.sm, paddingHorizontal: space.xl, paddingTop: space.md } });
