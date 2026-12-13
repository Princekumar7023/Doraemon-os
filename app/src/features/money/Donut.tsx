/**
 * A donut drawn with react-native-svg. It is uncovered clockwise once, as it first appears; without
 * motion (reduce-motion, and tests) there is nothing animated, only the slices.
 */
import { type PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useFill } from '@/features/home/charts';
import { chart, color, space } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
/** The cover is a little wider than the slices, so that no edge of them shows round it. */
const BLEED = 2;

export type Slice = { key: string; value: number; colour: string };

type Props = PropsWithChildren<{
  slices: Slice[];
  diameter: number;
  thickness: number;
  /** For screen readers; the figures themselves are in the legend. */
  label: string;
}>;

export function Donut({ slices, diameter, thickness, label, children }: Props) {
  const moving = useMotion();
  const fill = useFill(moving);
  const centre = diameter / 2;
  const radius = (diameter - thickness - BLEED) / 2;
  const around = 2 * Math.PI * radius;
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const gap = slices.length > 1 ? chart.sliceGap : 0;
  const circle = { cx: centre, cy: centre, r: radius, fill: 'none' };

  const arcs = slices.map((slice, index) => {
    const before = slices.slice(0, index).reduce((sum, other) => sum + other.value, 0);
    const length = (slice.value / total) * around;
    // A very thin slice is still drawn, as a sliver.
    return { ...slice, start: (before / total) * around, drawn: Math.max(length - gap, 1) };
  });

  const covering = useAnimatedProps(() => ({ strokeDashoffset: -around * fill.get() }));

  return (
    <View testID="donut" accessible accessibilityLabel={label} style={{ width: diameter, height: diameter }}>
      {/* Turned as a whole, so that the first slice starts at the top. */}
      <Svg width={diameter} height={diameter} style={styles.fromTop}>
        {arcs.map((arc) => (
          <Circle
            key={arc.key}
            testID={`slice-${arc.key}`}
            {...circle}
            stroke={arc.colour}
            strokeWidth={thickness}
            strokeDasharray={`${arc.drawn} ${around - arc.drawn}`}
            strokeDashoffset={-arc.start}
          />
        ))}
        {moving && (
          <AnimatedCircle
            testID="donut-cover"
            {...circle}
            stroke={color.base}
            strokeWidth={thickness + BLEED}
            strokeDasharray={`${around} ${around}`}
            animatedProps={covering}
          />
        )}
      </Svg>
      <View style={[styles.middle, { padding: thickness + space.xs }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  fromTop: { transform: [{ rotate: '-90deg' }] },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
