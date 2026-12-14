/** A ring that fills clockwise from the top, with its figure in the middle. */
import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { chart, color, space, type Accent } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { useFill } from './useFill';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The circle's length, and the part of it left undrawn, for a share of 0 to 1. */
export function ringArc(share: number, radius: number): { around: number; gap: number } {
  const around = 2 * Math.PI * radius;
  return { around, gap: around * (1 - Math.min(1, Math.max(0, share))) };
}

type Props = PropsWithChildren<{
  /** 0 to 1. */
  share: number;
  tone: Accent;
  /** A theme colour to draw with instead of the tone's (a chart palette colour). */
  paint?: string;
  diameter: number;
  thickness: number;
  /** The figure in words, for screen readers. */
  label: string;
  testID: string;
}>;

export function ProgressRing({ share, tone, paint, diameter, thickness, label, testID, children }: Props) {
  const moving = useMotion();
  const fill = useFill(moving);
  const centre = diameter / 2;
  const radius = (diameter - thickness) / 2;
  const { around, gap } = ringArc(share, radius);
  const drawn = useAnimatedProps(() => ({
    strokeDashoffset: around - (around - gap) * fill.get(),
  }));

  const circle = { cx: centre, cy: centre, r: radius, fill: 'none', stroke: paint ?? color[tone], strokeWidth: thickness };
  const arc = {
    ...circle,
    testID: `${testID}-arc`,
    strokeDasharray: `${around} ${around}`,
    strokeLinecap: 'round' as const,
  };

  return (
    <View testID={testID} accessible accessibilityLabel={label} style={{ width: diameter, height: diameter }}>
      {/* Turned as a whole, so that the arc starts at the top. */}
      <Svg width={diameter} height={diameter} style={styles.fromTop}>
        <Circle {...circle} strokeOpacity={chart.trackOpacity} />
        {/* Nothing for an empty ring: a round end would still leave a dot. */}
        {share > 0 &&
          (moving ? (
            <AnimatedCircle {...arc} animatedProps={drawn} />
          ) : (
            <Circle {...arc} strokeDashoffset={gap} />
          ))}
      </Svg>
      <View style={[styles.middle, { padding: thickness + space.xs }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  fromTop: { transform: [{ rotate: '-90deg' }] },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
