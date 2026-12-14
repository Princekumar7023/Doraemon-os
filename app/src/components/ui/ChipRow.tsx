import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { space } from '@/theme/theme';

type Props = PropsWithChildren<{
  testID?: string;
  /** Room around the chips, inside the strip, so that they scroll out to the screen's edges. */
  contentStyle?: StyleProp<ViewStyle>;
}>;

/** One line of chips that scrolls sideways. It never wraps and is never squeezed. */
export function ChipRow({ children, testID, contentStyle }: Props) {
  return (
    <ScrollView
      testID={testID}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.strip}
      contentContainerStyle={[styles.chips, contentStyle]}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Both are needed. A ScrollView also shrinks by default, so a long list below it would squash
  // the strip and cut the chips in half.
  strip: { flexGrow: 0, flexShrink: 0 },
  chips: { alignItems: 'center', gap: space.sm },
});
