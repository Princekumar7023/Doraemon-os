import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { color, radius, semantic, size, space, stroke, tint, type Tone } from '@/theme/theme';

import { AppText } from './AppText';
import { Badge } from './Badge';
import type { Icon } from './icons';
import { Press } from './Press';

type Props = {
  label: string;
  /** Left out for a chip that only opens something. */
  selected?: boolean;
  onPress: () => void;
  /** A chip that opens a category's screen: its tint, and its colour on the icon. */
  tone?: Tone;
  /** A count waiting behind it; nothing at 0. */
  badge?: number;
  /** Its place in the layout. */
  containerStyle?: StyleProp<ViewStyle>;
  disabled?: boolean;
  testID?: string;
  /** Drawn before the words; with an empty `label` the chip is the icon alone. */
  icon?: Icon;
  /** Required with an icon alone. */
  accessibilityLabel?: string;
  /** `radio` where exactly one of a group is chosen; `tab` for a choice of view. */
  accessibilityRole?: 'button' | 'radio' | 'tab';
};

/** One choice among a few. Chosen is solid cream with dark text, so it reads without colour. */
export function Chip(props: Props) {
  const { label, selected, onPress, disabled, testID, icon: IconShape, accessibilityLabel } = props;
  const { accessibilityRole = 'button', tone, badge, containerStyle } = props;
  return (
    <Press
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ ...(selected !== undefined && { selected }), disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      containerStyle={containerStyle}
      style={[
        styles.chip,
        tone && { backgroundColor: tint[tone].fill, borderColor: tint[tone].border },
        selected && styles.selected,
      ]}>
      {IconShape && (
        <IconShape size={size.iconSmall} color={selected ? color.base : tone ? semantic[tone] : color.text} />
      )}
      {label !== '' && (
        <AppText variant="label" style={[styles.label, selected && styles.selectedText]}>
          {label}
        </AppText>
      )}
      {badge !== undefined && badge > 0 && (
        <View>
          <Badge testID={testID && `${testID}-badge`} label={badge > 99 ? '99+' : String(badge)} />
        </View>
      )}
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
    flexDirection: 'row',
    gap: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  selected: { backgroundColor: color.text, borderColor: color.text },
  label: { flexShrink: 1 },
  selectedText: { color: color.base },
});
