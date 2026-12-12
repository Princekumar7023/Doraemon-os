import { StyleSheet } from 'react-native';

import { color, radius, size, space, stroke } from '@/theme/theme';

import { AppText } from './AppText';
import { Press } from './Press';
import { useEdge } from './surface';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
};

/** One choice among a few. Chosen is solid cream, so it reads without colour. */
export function Chip({ label, selected, onPress, disabled, testID }: Props) {
  const edge = useEdge();
  return (
    <Press
      testID={testID}
      accessibilityState={{ selected, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        selected ? styles.selected : { borderColor: edge },
      ]}>
      <AppText variant="label" style={selected && styles.selectedText}>
        {label}
      </AppText>
    </Press>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: size.touch,
    minWidth: size.touch,
    borderRadius: radius.pill,
    borderWidth: stroke.control,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  selected: { backgroundColor: color.text, borderColor: color.text },
  selectedText: { color: color.base },
});
