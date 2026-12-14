/** A category's last six months as a small line, and how it compares with last month, in words. */
import { StyleSheet, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { AppText } from '@/components/ui/AppText';
import { ArrowDownIcon, ArrowUpIcon } from '@/components/ui/icons';
import { color, radius, size, space, stroke } from '@/theme/theme';

import type { Change } from './insights';

/** The line's corners, inside a box of the sparkline's size; nothing spent sits on the floor. */
export function sparkPoints(values: number[], width: number, height: number, inset: number): string {
  const most = Math.max(0, ...values);
  const step = (width - 2 * inset) / Math.max(1, values.length - 1);
  return values
    .map((value, index) => {
      const share = most > 0 ? value / most : 0;
      return `${inset + index * step},${height - inset - share * (height - 2 * inset)}`;
    })
    .join(' ');
}

type Props = {
  category: string;
  values: number[];
  change: Change | null;
  /** The category's colour. */
  colour: string;
};

export function CategoryTrend({ category, values, change, colour }: Props) {
  const { width, height, line } = size.sparkline;
  const tone = change?.direction === 'up' ? 'danger' : change?.direction === 'down' ? 'green' : 'text2';
  const Arrow = change?.direction === 'up' ? ArrowUpIcon : change?.direction === 'down' ? ArrowDownIcon : null;

  return (
    <View
      testID={`category-trend-${category}`}
      accessible
      accessibilityLabel={`${category}, 6 mahine ka trend${change ? `: ${change.text}` : ''}`}
      style={styles.line}>
      <Svg width={width} height={height}>
        <Polyline
          points={sparkPoints(values, width, height, line)}
          fill="none"
          stroke={colour}
          strokeWidth={line}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      {change && (
        <View style={styles.chip}>
          {Arrow && <Arrow size={size.iconSmall} color={color[tone]} weight="bold" />}
          <AppText testID={`category-change-${category}`} variant="caption" tone={tone} style={styles.shrink}>
            {change.text}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    flexShrink: 1,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    borderWidth: stroke.control,
    borderColor: color.border,
  },
  shrink: { flexShrink: 1 },
});
