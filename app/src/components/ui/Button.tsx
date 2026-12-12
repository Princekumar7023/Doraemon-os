import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { color, motion, radius, sink, size, space, stroke } from '@/theme/theme';

import { AppText } from './AppText';
import type { Icon } from './icons';
import { Press, tick } from './Press';
import { useEdge } from './surface';

type Props = {
  label: string;
  onPress: () => void;
  /** `primary` is the yellow key: one per screen. */
  variant?: 'primary' | 'ghost';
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

function Label({ label, icon: IconShape, tone }: Pick<Props, 'label' | 'icon'> & { tone: 'onYellow' | 'text' | 'text2' }) {
  return (
    <View style={styles.label}>
      {IconShape && <IconShape size={size.iconSmall} color={color[tone]} weight="bold" />}
      <AppText variant="button" tone={tone} style={styles.center}>
        {label}
      </AppText>
    </View>
  );
}

/** Sits above its own side and sinks into it when pressed, like a real key. */
function Primary({ label, onPress, disabled, busy, icon, testID, accessibilityLabel, style }: Props) {
  const off = Boolean(disabled || busy);
  const down = useSharedValue(0);
  const key = useAnimatedStyle(() => ({ transform: [{ translateY: down.get() * sink }] }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      onPressIn={() => {
        down.set(withSpring(1, motion.spring.fast));
        tick();
      }}
      onPressOut={() => {
        down.set(withSpring(0, motion.spring.fast));
      }}
      style={style}>
      <View style={styles.seat}>
        {!off && <View style={styles.side} />}
        <Animated.View style={[styles.face, off && styles.faceOff, key]}>
          <Label label={label} icon={icon} tone={off ? 'text2' : 'onYellow'} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

function Ghost({ label, onPress, disabled, busy, icon, testID, accessibilityLabel, style }: Props) {
  const edge = useEdge();
  const off = Boolean(disabled || busy);
  return (
    <Press
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      containerStyle={style}
      style={[styles.ghost, { borderColor: off ? color.divider : edge }]}>
      <Label label={label} icon={icon} tone={off ? 'text2' : 'text'} />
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

/** The main button as a round key, floating over a list. */
export function Fab({ icon: IconShape, label, onPress, testID, style }: FabProps) {
  const down = useSharedValue(0);
  const key = useAnimatedStyle(() => ({ transform: [{ translateY: down.get() * sink }] }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={() => {
        down.set(withSpring(1, motion.spring.fast));
        tick();
      }}
      onPressOut={() => {
        down.set(withSpring(0, motion.spring.fast));
      }}
      style={style}>
      <View style={styles.seat}>
        <View style={[styles.side, styles.round]} />
        <Animated.View style={[styles.fabFace, key]}>
          <IconShape size={size.icon} color={color.onYellow} weight="bold" />
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { borderRadius: radius.pill },
  fabFace: {
    width: size.fab,
    height: size.fab,
    borderRadius: radius.pill,
    backgroundColor: color.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The side shows below the face. It starts one `sink` down, so the face covers it exactly when
  // pressed. It is its own view and never changes colour: Android can drop the rounded corners of a
  // view that goes from transparent to filled.
  seat: { paddingBottom: sink },
  side: {
    position: 'absolute',
    top: sink,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.button,
    backgroundColor: color.yellowEdge,
  },
  face: {
    minHeight: size.touch,
    borderRadius: radius.button,
    backgroundColor: color.yellow,
    justifyContent: 'center',
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
  faceOff: { backgroundColor: color.higher },
  ghost: {
    minHeight: size.touch,
    borderRadius: radius.button,
    borderWidth: stroke.control,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  label: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  center: { textAlign: 'center', flexShrink: 1 },
});
