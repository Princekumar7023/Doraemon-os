import type { PropsWithChildren, ReactNode } from 'react';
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
  return (
    <View style={styles.row}>
      {onPress ? (
        <Pressable
          {...props}
          accessibilityRole={accessibilityRole ?? 'button'}
          onPress={onPress}
          android_ripple={{ color: color.higher }}
          style={styles.main}>
          {children}
        </Pressable>
      ) : (
        <View style={styles.main}>{children}</View>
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
    borderBottomColor: color.divider,
  },
  main: {
    flex: 1,
    minHeight: size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
  },
});
