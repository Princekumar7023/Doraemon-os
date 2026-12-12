import { StyleSheet } from 'react-native';

import { color, radius, size } from '@/theme/theme';

import type { Icon } from './icons';
import { Press } from './Press';

type Props = {
  icon: Icon;
  /** Required: an icon alone says nothing to a screen reader. */
  label: string;
  onPress: () => void;
  testID?: string;
};

export function IconButton({ icon: IconShape, label, onPress, testID }: Props) {
  return (
    <Press testID={testID} accessibilityLabel={label} onPress={onPress} style={styles.target}>
      <IconShape size={size.icon} color={color.text2} />
    </Press>
  );
}

const styles = StyleSheet.create({
  target: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
