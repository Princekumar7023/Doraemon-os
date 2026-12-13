import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui/AppText';
import { Mascot } from '@/components/ui/Mascot';
import { color, motion, size, space } from '@/theme/theme';

type Props = {
  named: boolean;
  bobbing: boolean;
  onRobotShown: () => void;
};

/**
 * The native splash, drawn again by the app: same colour, and the same robot at the same size in
 * the middle of the whole window. Keep it in step with expo-splash-screen in app.json.
 */
export function LaunchScreen({ named, bobbing, onRobotShown }: Props) {
  const lift = useSharedValue(0);

  useEffect(() => {
    if (!bobbing) return;
    const { bob, bobMs, fadeMs } = motion.launch;
    const float = withRepeat(
      withSequence(withTiming(-bob, { duration: bobMs }), withTiming(0, { duration: bobMs })),
      -1,
    );
    // Held still until the native splash is gone, or the robot would be seen twice.
    lift.set(withDelay(fadeMs, float));
    return () => cancelAnimation(lift);
  }, [bobbing, lift]);

  const bobStyle = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() }] }));

  return (
    <View testID="launch-screen" style={styles.page}>
      <View style={styles.centre}>
        <Animated.View style={bobStyle}>
          <Mascot mood="happy" size={size.splashMascot} onShown={onRobotShown} />
        </Animated.View>
        {/* Placed out of the flow, so that it does not push the robot off centre. */}
        {named && (
          <AppText variant="heading" style={styles.name}>
            Doraemon
          </AppText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.base, alignItems: 'center', justifyContent: 'center' },
  centre: { width: size.splashMascot, height: size.splashMascot },
  name: {
    position: 'absolute',
    top: size.splashMascot + space.sm,
    // Wider than the robot, so a large phone font still fits on one line.
    left: -size.splashMascot / 2,
    right: -size.splashMascot / 2,
    textAlign: 'center',
  },
});
