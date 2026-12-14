/** The last 30 days' weights as one line. Still: nothing on it moves. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { color, size } from '@/theme/theme';

type Props = {
  points: { day: string; kg: number }[];
  from: string;
  today: string;
  label: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function Sparkline({ points, from, today, label }: Props) {
  const [width, setWidth] = useState(0);
  const { height, line, dot } = size.trendLine;
  const span = Math.max(1, (Date.parse(today) - Date.parse(from)) / DAY_MS);
  const low = Math.min(...points.map((point) => point.kg));
  const range = Math.max(...points.map((point) => point.kg)) - low;
  const at = points.map((point) => ({
    day: point.day,
    x: dot + ((Date.parse(point.day) - Date.parse(from)) / DAY_MS / span) * (width - 2 * dot),
    // A flat line sits in the middle.
    y: range === 0 ? height / 2 : height - dot - ((point.kg - low) / range) * (height - 2 * dot),
  }));

  return (
    <View
      testID="weight-sparkline"
      accessible
      accessibilityLabel={label}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={styles.box}>
      {width > 0 && (
        <Svg width={width} height={height}>
          {at.length > 1 && (
            <Polyline
              points={at.map((point) => `${point.x},${point.y}`).join(' ')}
              fill="none"
              stroke={color.purple}
              strokeWidth={line}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {at.map((point) => (
            <Circle key={point.day} cx={point.x} cy={point.y} r={dot} fill={color.purple} />
          ))}
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: size.trendLine.height },
});
