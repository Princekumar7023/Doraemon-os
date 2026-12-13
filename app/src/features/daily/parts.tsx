/** The loading and could-not-load states the briefing and learning cards share. */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { WarningCircleIcon, WifiSlashIcon } from '@/components/ui/icons';
import { Mascot } from '@/components/ui/Mascot';
import { AiError, AiOfflineError } from '@/lib/ai';
import { failureKind, failureText } from '@/lib/errors';
import { color, motion, radius, size, space, stroke } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

const BARS = ['92%', '78%', '55%'] as const;

/** Bars that brighten one after another while something is on its way. Still under reduce-motion. */
export function Shimmer({ testID }: { testID: string }) {
  return (
    <View testID={testID} accessible accessibilityLabel="Load ho raha hai" style={styles.shimmer}>
      {BARS.map((width, index) => (
        <ShimmerBar key={width} width={width} delay={index * motion.daily.lineStepMs} />
      ))}
    </View>
  );
}

function ShimmerBar({ width, delay }: { width: (typeof BARS)[number]; delay: number }) {
  const moving = useMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!moving) return;
    opacity.set(withDelay(delay, withRepeat(withTiming(motion.pulseLow, { duration: motion.pulseMs }), -1, true)));
    return () => cancelAnimation(opacity);
  }, [moving, delay, opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[styles.bar, { width }, pulse]} />;
}

export const isOffline = (error: unknown) =>
  error instanceof AiOfflineError || failureKind(error) === 'network';

/** An AI error says itself; anything else is worded as every other failed load is. */
export const problemText = (error: unknown, failed: string) =>
  error instanceof AiError ? error.message : failureText(error, failed, `Net nahi hai. ${failed}`);

type ProblemProps = {
  testID: string;
  error: unknown;
  failed: string;
  onRetry: () => void;
  /** With the robot. One per screen, so not every card asks for it. */
  robot?: boolean;
};

export function Problem({ testID, error, failed, onRetry, robot }: ProblemProps) {
  const offline = isOffline(error);
  const IconShape = offline ? WifiSlashIcon : WarningCircleIcon;
  return (
    <View testID={`${testID}-error`} style={styles.problem}>
      {robot && <Mascot mood={offline ? 'sleepy' : 'thinking'} size={size.mascotCard} />}
      <View style={styles.words}>
        <IconShape size={size.icon} color={color.gold} />
        <AppText variant="label" style={styles.shrink}>
          {problemText(error, failed)}
        </AppText>
      </View>
      <Button testID={`${testID}-retry`} variant="ghost" label="Dobara try karo" onPress={onRetry} />
    </View>
  );
}

export const cardStyle = {
  padding: space.lg,
  gap: space.md,
  borderRadius: radius.card,
  borderWidth: stroke.divider,
  borderColor: color.border,
  backgroundColor: color.surface,
} as const;

const styles = StyleSheet.create({
  shimmer: { gap: space.md, paddingVertical: space.xs },
  bar: { height: space.md, borderRadius: radius.pill, backgroundColor: color.raised },
  problem: { gap: space.md, alignItems: 'center' },
  words: { flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'stretch' },
  shrink: { flexShrink: 1 },
});
