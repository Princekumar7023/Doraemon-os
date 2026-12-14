import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { color, size, space, stroke } from '@/theme/theme';

type Props = PropsWithChildren<
  Pick<PressableProps, 'onPress' | 'testID' | 'accessibilityRole' | 'accessibilityState' | 'accessibilityLabel'> & {
    /** A second control beside the pressable part, such as delete. */
    trailing?: ReactNode;
  }
>;

/** A list line with a thin divider under it: no card. */
export function Row({ children, trailing, onPress, accessibilityRole, ...props }: Props) {
  const [pressed, setPressed] = useState(false);
  // The tint reaches a little past the words, without moving them.
  const main = [styles.main, !trailing && styles.alone];
  return (
    <View style={styles.row}>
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
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.border,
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
