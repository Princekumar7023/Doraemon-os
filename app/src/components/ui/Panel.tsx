import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, space, stroke, tileTint, type TileTone } from '@/theme/theme';

type Props = PropsWithChildren<{ tone: TileTone; testID?: string; style?: StyleProp<ViewStyle> }>;

/** A tile that only shows: the same dark block in a category's colour, with nothing to press. */
export function Panel({ tone, children, testID, style }: Props) {
  return (
    <View testID={testID} style={[styles.panel, { backgroundColor: tileTint[tone].fill, borderColor: tileTint[tone].border }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.card, borderWidth: stroke.divider, padding: space.xl, gap: space.xs },
});
