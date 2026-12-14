/**
 * Rings and upright bars drawn with react-native-svg. Each fills once, as it first
 * appears. Without motion (reduce-motion, and tests) there is nothing animated at all: the plain
 * shapes are drawn with their final figures.
 */
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';

import { useFill } from '@/components/ui/useFill';
import { color } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

export { useFill };
export { ProgressRing as Ring } from '@/components/ui/ProgressRing';

type BarProps = {
  testID: string;
  height: number;
  /** The chart's measurements, from the theme. */
  chart: { height: number; bar: number; barRadius: number; baseline: number };
  fill: string;
  /** The colour of the line it stands on. */
  floor?: string;
};

/** One upright bar on its floor, growing once. */
export function Bar({ testID, height, chart: measure, fill: paint, floor = color.pinkDim }: BarProps) {
  const moving = useMotion();
  const fill = useFill(moving);
  const { height: tall, bar: width, barRadius, baseline } = measure;
  const drawn = useAnimatedProps(() => ({
    height: height * fill.get(),
    y: tall - height * fill.get(),
  }));
  const shape = { testID, x: 0, width, rx: barRadius, fill: paint };

  return (
    <Svg width={width} height={tall + baseline}>
      {/* The floor, so that a day with nothing still has its place. */}
      <Rect x={0} y={tall} width={width} height={baseline} fill={floor} />
      {height > 0 &&
        (moving ? (
          <AnimatedRect {...shape} animatedProps={drawn} />
        ) : (
          <Rect {...shape} y={tall - height} height={height} />
        ))}
    </Svg>
  );
}
