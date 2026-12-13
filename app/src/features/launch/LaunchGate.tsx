import { useCallback, useEffect, useState, type PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { LaunchingContext } from '@/components/ui/launching';
import { useAuth } from '@/lib/auth';
import { useFontsStatus } from '@/theme/fonts';
import { color, motion } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { LaunchScreen } from './LaunchScreen';
import { hideSplash } from './splash';

/**
 * Holds the app back until its fonts and the saved session are ready, or until it has waited long
 * enough. `LaunchScreen`, which looks exactly like the native splash, lies over everything from the
 * first frame: the native splash lifts off it, never off the app, and it then fades into the first
 * screen. A slow start stays on it, with the name added.
 *
 * Android can show a frame of whatever is underneath while it takes its splash away, which is why
 * nothing but that copy may be underneath.
 *
 * Once open it never closes, so `children` may treat an unread session as signed out.
 */
export function LaunchGate({ children }: PropsWithChildren) {
  const { status } = useAuth();
  const fonts = useFontsStatus();
  const moving = useMotion();

  const [slow, setSlow] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [robotShown, setRobotShown] = useState(false);
  /** The native splash is gone, and the copy is what is being looked at. */
  const [lifted, setLifted] = useState(false);
  const [faded, setFaded] = useState(false);

  const open = gaveUp || (status !== 'loading' && fonts.settled);
  const covered = !(open && lifted && (!moving || faded));

  useEffect(() => {
    if (open) return;
    const slowTimer = setTimeout(() => setSlow(true), motion.launch.slowMs);
    const giveUpTimer = setTimeout(() => setGaveUp(true), motion.launch.giveUpMs);
    return () => {
      clearTimeout(slowTimer);
      clearTimeout(giveUpTimer);
    };
  }, [open]);

  // A robot that never reports in must not keep a ready app behind the splash.
  useEffect(() => {
    if (!open || robotShown) return;
    const timer = setTimeout(() => setRobotShown(true), motion.launch.slowMs);
    return () => clearTimeout(timer);
  }, [open, robotShown]);

  // The native splash goes once the copy is drawn, if the app is ready or the start is slow.
  const letGo = gaveUp || (robotShown && (open || slow));
  useEffect(() => {
    if (!letGo) return;
    let timer: ReturnType<typeof setTimeout>;
    // Two frames, so that the copy is on the screen before the splash lifts.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        hideSplash();
        timer = setTimeout(() => setLifted(true), motion.launch.handoffMs);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [letGo]);

  // Then the copy fades away over the first screen.
  const opacity = useSharedValue(1);
  const fading = open && lifted && moving;
  useEffect(() => {
    if (!fading) return;
    opacity.set(withTiming(0, { duration: motion.launch.fadeMs }));
    const timer = setTimeout(() => setFaded(true), motion.launch.fadeMs);
    return () => clearTimeout(timer);
  }, [fading, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  const showRobot = useCallback(() => setRobotShown(true), []);

  return (
    <View style={styles.fill}>
      {open && <LaunchingContext value={covered}>{children}</LaunchingContext>}
      {covered && (
        <Animated.View style={[styles.copy, fade]}>
          <LaunchScreen
            named={slow && fonts.loaded}
            bobbing={slow && lifted && moving}
            onRobotShown={showRobot}
          />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.base },
  // Lets taps through to the screen that is appearing under it.
  copy: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
});
