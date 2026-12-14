import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { color, radius, size, space, stroke, tint, type Tone } from '@/theme/theme';

type Props = PropsWithChildren<
  Pick<PressableProps, 'onPress' | 'testID' | 'accessibilityRole' | 'accessibilityState' | 'accessibilityLabel'> & {
    /** A second control beside the pressable part, such as delete. */
    trailing?: ReactNode;
    /** Makes the line a small card tinted for its category, in place of the divider. */
    tone?: Tone;
  }
>;

/** A list line with a thin divider under it, or with a `tone` a tinted card. */
export function Row({ children, trailing, onPress, accessibilityRole, tone, ...props }: Props) {
  const [pressed, setPressed] = useState(false);
  // The tint reaches a little past the words, without moving them.
  const main = [styles.main, !trailing && styles.alone];
  return (
    <View style={[styles.row, tone ? [styles.card, { backgroundColor: tint[tone].fill, borderColor: tint[tone].border }] : styles.line]}>
      {onPress ? (
        <Pressable
          {...props}
          accessibilityRole={accessibilityRole ?? 'button'}
          onPress={onPress}
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          style={[...main, pressed && styles.pressed]}>
          {children}
        </Pressable>
      ) : (
        <View testID={props.testID} style={main}>
          {children}
        </View>
      )}
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: space.xl,
  },
  line: { borderBottomWidth: stroke.divider, borderBottomColor: color.border },
  card: {
    marginBottom: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.input,
    borderWidth: stroke.divider,
  },
  main: {
    flex: 1,
    minHeight: size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    marginLeft: -space.sm,
    paddingLeft: space.sm,
  },
  alone: { marginRight: -space.sm, paddingRight: space.sm },
  pressed: { backgroundColor: color.raised },
});
