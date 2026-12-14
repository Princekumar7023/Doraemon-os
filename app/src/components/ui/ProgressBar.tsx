import { StyleSheet, View } from 'react-native';

import { color, radius, size, type Accent } from '@/theme/theme';

type Props = {
  /** 0 to 100; anything outside is drawn as empty or full. */
  percent: number;
  tone: Accent;
  /** What is being measured, for screen readers. */
  label: string;
  testID?: string;
  /** The thin bar inside a small card. */
  mini?: boolean;
};

/** How far along a goal is. The figure must also be written beside it. */
export function ProgressBar({ percent, tone, label, testID, mini }: Props) {
  const now = Math.min(100, Math.max(0, Math.round(percent) || 0));
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now }}
      style={[styles.track, mini && styles.mini]}>
      <View style={[styles.fill, { width: `${now}%`, backgroundColor: color[tone] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: size.bar,
    borderRadius: radius.pill,
    // Decoration, not a control edge: light enough that an empty bar can still be seen.
    backgroundColor: color.border,
    overflow: 'hidden',
  },
  mini: { height: size.miniBar },
  // Its colour is set on mount and never changes, so Android keeps the rounded corners.
  fill: { height: '100%', borderRadius: radius.pill },
});
