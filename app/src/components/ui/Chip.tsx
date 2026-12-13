import { StyleSheet } from 'react-native';

import { color, radius, size, space, stroke } from '@/theme/theme';

import { AppText } from './AppText';
import { Press } from './Press';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
  /** `radio` where exactly one of a group is chosen; `tab` for a choice of view. */
  accessibilityRole?: 'button' | 'radio' | 'tab';
};

/** One choice among a few. Chosen is solid cream with dark text, so it reads without colour. */
export function Chip({ label, selected, onPress, disabled, testID, accessibilityRole = 'button' }: Props) {
  return (
    <Press
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ selected, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, selected && styles.selected]}>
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
    borderColor: color.edge,
    // Filled either way: Android can drop the corners of a view that goes from clear to filled.
    backgroundColor: color.raised,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  selected: { backgroundColor: color.text, borderColor: color.text },
  selectedText: { color: color.base },
});
