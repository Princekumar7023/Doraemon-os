import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, space, tile, type TileTone } from '@/theme/theme';

type Props = PropsWithChildren<{ tone: TileTone; testID?: string; style?: StyleProp<ViewStyle> }>;

/** A tile that only shows: the same dark block in a category's colour, with nothing to press. */
export function Panel({ tone, children, testID, style }: Props) {
  return (
    <View testID={testID} style={[styles.panel, { backgroundColor: tile[tone] }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.card, padding: space.xl, gap: space.xs },
});
