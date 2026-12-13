import { StyleSheet } from 'react-native';

import { color, radius, size } from '@/theme/theme';

import type { Icon } from './icons';
import { Press } from './Press';

type Props = {
  icon: Icon;
  /** Required: an icon alone says nothing to a screen reader. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
};

export function IconButton({ icon: IconShape, label, onPress, disabled, testID }: Props) {
  return (
    <Press
      testID={testID}
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      containerStyle={styles.target}
      style={[styles.target, styles.face]}>
      <IconShape size={size.icon} color={disabled ? color.edge : color.text2} />
    </Press>
  );
}

const styles = StyleSheet.create({
  target: { width: size.touch, height: size.touch },
  face: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
