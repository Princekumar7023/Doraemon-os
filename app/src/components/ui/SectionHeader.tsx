import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { semantic, size, space, type Tone } from '@/theme/theme';

import { AppText } from './AppText';
import type { Icon } from './icons';

type Props = {
  title: string;
  icon?: Icon;
  tone?: Tone;
  /** One control at the right. */
  action?: ReactNode;
};

/** The head of a card or a section. */
export function SectionHeader({ title, icon: IconShape, tone, action }: Props) {
  return (
    <View style={styles.head}>
      {IconShape && tone && <IconShape size={size.icon} color={semantic[tone]} />}
      <AppText variant="heading" accessibilityRole="header" style={styles.title}>
        {title}
      </AppText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1 },
});
