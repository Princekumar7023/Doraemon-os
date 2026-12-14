/** One bar a day against a target line. Still: nothing on it moves. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { color, size, space, stroke } from '@/theme/theme';

import { AppText } from '@/components/ui/AppText';

type Props = {
  values: number[];
  /** Null draws no line. */
  target: number | null;
  /** The first and last day, under the chart. */
  from: string;
  to: string;
  /** The whole chart in words. */
  label: string;
  testID: string;
};

export function BarChart({ values, target, from, to, label, testID }: Props) {
  const [width, setWidth] = useState(0);
  const { height, barMin, barRadius, baseline } = size.dayChart;
  const top = Math.max(1, target ?? 0, ...values);
  const slot = values.length ? width / values.length : 0;
  const y = (value: number) => height - (value / top) * height;

  return (
    <View testID={testID} accessible accessibilityLabel={label} style={styles.box}>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height }}>
        {width > 0 && (
          <Svg width={width} height={height}>
            <Rect x={0} y={height - baseline} width={width} height={baseline} fill={color.border} />
            {values.map((value, index) =>
              value > 0 ? (
                <Rect
                  key={index}
                  x={index * slot + slot * 0.15}
                  y={Math.min(y(value), height - barMin)}
                  width={slot * 0.7}
                  height={Math.max(barMin, (value / top) * height)}
                  rx={Math.min(barRadius, slot * 0.35)}
                  fill={target !== null && value > target ? color.orange : color.coral}
                />
              ) : null,
            )}
            {target !== null && (
              <Line
                x1={0}
                x2={width}
                y1={Math.max(stroke.control, y(target))}
                y2={Math.max(stroke.control, y(target))}
                stroke={color.text2}
                strokeWidth={stroke.control}
                strokeDasharray="6 4"
              />
            )}
          </Svg>
        )}
      </View>
      <View style={styles.ends}>
        <AppText variant="caption" tone="text2">
          {from}
        </AppText>
        <AppText variant="caption" tone="text2">
          {to}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xs },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
});
