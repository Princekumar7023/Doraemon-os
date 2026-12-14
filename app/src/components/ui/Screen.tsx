import { useIsFocused } from 'expo-router';
import { use, useEffect, useRef, useState, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, motion, size, space } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { AppText } from './AppText';
import { LaunchingContext } from './launching';

type Props = PropsWithChildren<{
  /** The big heading. Leave out on screens that have a navigation header. */
  title?: string;
  /** A control at the right of the title, such as "⋮". */
  action?: ReactNode;
  /** False under a navigation header, which already clears the status bar. */
  topInset?: boolean;
}>;

/** The page: dark, clear of the status bar, arriving with a short fade and slide. */
export function Screen({ children, title, action, topInset = true }: Props) {
  const insets = useSafeAreaInsets();
  const moving = useMotion();
  // The page that is there as the splash lifts is already in place; decided once, on mount.
  const launching = use(LaunchingContext);
  const [atLaunch] = useState(launching);
  const still = useRef(atLaunch);
  const opacity = useSharedValue(moving && !atLaunch ? 0 : 1);
  const offset = useSharedValue(moving && !atLaunch ? motion.slide : 0);

  // Runs on mount whatever navigation says, then again on each return. A focus event must not be
  // what makes the page visible: the first screen after launch does not always get one.
  const focused = useIsFocused();
  const arrived = useRef(false);
  useEffect(() => {
    // Once left, the launch page arrives like any other when you come back to it.
    if (arrived.current && !focused) still.current = false;
    if (!moving || still.current) {
      arrived.current = true;
      opacity.set(1);
      offset.set(0);
      return;
    }
    if (arrived.current && !focused) return;
    arrived.current = true;
    opacity.set(0);
    offset.set(motion.slide);
    opacity.set(withTiming(1, { duration: motion.fadeMs }));
    offset.set(withSpring(0, motion.spring.standard));
  }, [focused, moving, opacity, offset]);

  const enter = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: offset.get() }],
  }));

  return (
    <View style={[styles.page, { paddingTop: topInset ? insets.top : 0 }]}>
      <Animated.View style={[styles.fill, enter]}>
        {title && (
          // Beside a control, the gutter keeps it clear of Expo's floating gear in development.
          <View style={[styles.heading, action !== undefined && (__DEV__ ? styles.clearOfTools : styles.clear)]}>
            <AppText variant="title" accessibilityRole="header" style={styles.title}>
              {title}
            </AppText>
            {action}
          </View>
        )}
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.base },
  fill: { flex: 1 },
  heading: { flexDirection: 'row', alignItems: 'center' },
  clear: { paddingRight: space.sm },
  clearOfTools: { paddingRight: size.toolsGutter },
  title: { flex: 1, paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.xs },
});
