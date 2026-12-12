import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/theme';

import { AppText } from './AppText';
import { Mascot, type Mood } from './Mascot';

type Props = {
  title: string;
  message?: string;
  mascot?: Mood;
  /** Usually one button. */
  action?: ReactNode;
};

/** Nothing here yet, or nothing could be loaded. */
export function EmptyState({ title, message, mascot, action }: Props) {
  return (
    <View style={styles.box}>
      {mascot && <Mascot mood={mascot} />}
      <AppText variant="heading" style={styles.center}>
        {title}
      </AppText>
      {message && (
        <AppText tone="text2" style={styles.center}>
          {message}
        </AppText>
      )}
      {action && <View style={styles.action}>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', paddingHorizontal: space.xxl, paddingVertical: space.xxl, gap: space.sm },
  center: { textAlign: 'center' },
  action: { marginTop: space.md },
});
