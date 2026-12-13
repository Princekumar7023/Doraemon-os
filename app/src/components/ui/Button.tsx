import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { color, radius, size, space, stroke } from '@/theme/theme';

import { AppText } from './AppText';
import { Glow } from './Glow';
import type { Icon } from './icons';
import { Press } from './Press';

type Props = {
  label: string;
  onPress: () => void;
  /** `primary` is the gold main button: one per screen. `ghost` is every other button. */
  variant?: 'primary' | 'ghost';
  /** False for a `primary` that is not the one to press right now, so it does not glow. */
  glow?: boolean;
  disabled?: boolean;
  /** Working on it: disabled, and marked busy for screen readers. */
  busy?: boolean;
  icon?: Icon;
  testID?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Button(props: Props) {
  return props.variant === 'ghost' ? <Ghost {...props} /> : <Primary {...props} />;
}

function Primary({ label, onPress, glow = true, disabled, busy, icon: IconShape, testID, accessibilityLabel, style }: Props) {
  const off = Boolean(disabled || busy);
  const tone = off ? 'text2' : 'onGold';
  return (
    <Press
      testID={testID}
      haptic
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      containerStyle={style}
      style={styles.seat}>
      {glow && !off && <Glow />}
      {/* Keyed, so each fill is its own view: Android can drop the corners of one that changes it. */}
      <View key={off ? 'off' : 'on'} style={[styles.button, off ? styles.off : styles.gold]}>
        {IconShape && <IconShape size={size.iconSmall} color={color[tone]} weight="bold" />}
        <AppText variant="button" tone={tone} style={styles.center}>
          {label}
        </AppText>
      </View>
    </Press>
  );
}

/** Quiet: an outline that reads on any surface. */
function Ghost({ label, onPress, disabled, busy, icon: IconShape, testID, accessibilityLabel, style }: Props) {
  const off = Boolean(disabled || busy);
  const tone = off ? 'text2' : 'text';
  return (
    <Press
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      containerStyle={style}
      style={[styles.button, styles.quiet, off && styles.quietOff]}>
      {IconShape && <IconShape size={size.iconSmall} color={color[tone]} />}
      <AppText variant="label" tone={tone} style={styles.center}>
        {label}
      </AppText>
    </Press>
  );
}

type FabProps = {
  icon: Icon;
  label: string;
  onPress: () => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** The main button as a round "+", floating over a list. */
export function Fab({ icon: IconShape, label, onPress, testID, style }: FabProps) {
  return (
    <Press
      testID={testID}
      haptic
      accessibilityLabel={label}
      onPress={onPress}
      containerStyle={style}
      style={styles.seat}>
      <Glow />
      <View style={styles.fabFace}>
        <IconShape size={size.icon} color={color.onGold} weight="bold" />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  seat: { justifyContent: 'center' },
  button: {
    minHeight: size.touch,
    borderRadius: radius.button,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  gold: { backgroundColor: color.gold },
  off: { backgroundColor: color.raised, borderWidth: stroke.control, borderColor: color.border },
  quiet: { borderWidth: stroke.control, borderColor: color.edge },
  quietOff: { borderColor: color.border },
  center: { textAlign: 'center', flexShrink: 1 },
  fabFace: {
    width: size.fab,
    height: size.fab,
    borderRadius: radius.pill,
    backgroundColor: color.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
