import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { size, space } from '@/theme/theme';

import { AppText } from './AppText';
import { IconButton } from './IconButton';
import { ArrowLeftIcon } from './icons';

/**
 * Back arrow, title and one control on the right, for a screen that draws its own header
 * (`headerShown: false`).
 */
export function ScreenHeader({ title, action }: { title: string; action?: ReactNode }) {
  const router = useRouter();
  return (
    <View style={[styles.bar, __DEV__ && styles.clearOfTools]}>
      <IconButton
        testID="header-back"
        icon={ArrowLeftIcon}
        label="Back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))}
      />
      <AppText variant="heading" accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {title}
      </AppText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  // Expo's floating gear would cover the control. Development builds only.
  clearOfTools: { paddingRight: size.toolsGutter },
  title: { flex: 1 },
});
