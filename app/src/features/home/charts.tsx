/**
 * Home's rings and spending bars, drawn with react-native-svg. Each fills once, as it first
 * appears. Without motion (reduce-motion, and tests) there is nothing animated at all: the plain
 * shapes are drawn with their final figures.
 */
import { useEffect, type PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Rect } from 'react-native-svg';

import { AppText } from '@/components/ui/AppText';
import { useAmounts } from '@/lib/privacy';
import { chart, color, maxFontScale, motion, size, space, type Accent } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { barHeights, ringArc, shortDay, weekday } from './logic';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedRect = Animated.createAnimatedComponent(Rect);

/** Goes from 0 to 1 once, from the moment the shape is on screen. */
export function useFill(moving: boolean) {
  const progress = useSharedValue(moving ? 0 : 1);
  useEffect(() => {
    progress.set(moving ? withTiming(1, { duration: motion.countUpMs }) : 1);
  }, [moving, progress]);
  return progress;
}

type RingProps = PropsWithChildren<{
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

/** A ring that fills clockwise from the top, with its figure in the middle. */
export function Ring({ share, tone, paint, diameter, thickness, label, testID, children }: RingProps) {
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

type SpendBarsProps = {
  /** India dates, oldest first, ending with today. */
  days: string[];
  amounts: number[];
  today: string;
};

/**
 * Spending on each of the last seven days. Today's bar is the bright one and says "Aaj", so it does
 * not rest on colour. Every day is read out with its amount.
 */
export function SpendBars({ days, amounts, today }: SpendBarsProps) {
  const heights = barHeights(amounts, size.spendChart.height, size.spendChart.barMin);
  const money = useAmounts();
  return (
    <View testID="spend-chart" style={styles.chart}>
      {days.map((day, index) => {
        const isToday = day === today;
        const name = isToday ? 'Aaj' : weekday(day);
        return (
          <View
            key={day}
            testID={`spend-bar-${day}`}
            accessible
            accessibilityLabel={`${name}, ${shortDay(day)}: ${money.say(amounts[index])}`}
            style={styles.column}>
            <Bar
              testID={`spend-fill-${day}`}
              height={heights[index]}
              chart={size.spendChart}
              fill={isToday ? color.pink : color.pinkDim}
            />
            <AppText
              variant="caption"
              tone={isToday ? 'text' : 'text2'}
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={maxFontScale.tab}>
              {name}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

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

const styles = StyleSheet.create({
  fromTop: { transform: [{ rotate: '-90deg' }] },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  // Stops short of Home's "+", which floats over the bottom right: today's bar is never under it.
  chart: { flexDirection: 'row', alignItems: 'flex-end', paddingRight: space.lg + size.fab - 2 * space.xl },
  column: { flex: 1, alignItems: 'center', gap: space.xs },
});
