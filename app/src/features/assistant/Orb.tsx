import { useIsFocused } from 'expo-router';
import { useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Glow } from '@/components/ui/Glow';
import { color, motion, size as sizes } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

/** idle: breathing and a blink now and then. thinking: eyes aside, a turning light. dim: an error. */
export type OrbState = 'idle' | 'thinking' | 'dim';

// The orb is drawn on a 100 x 100 grid and scaled.
const BODY_R = 42;
const EYE = { width: 0.1, height: 0.18, top: 0.4, gap: 0.14 };
const GLOW_SPREAD = 0.3;
const DIM_OPACITY = 0.45;

const svgId = (raw: string) => raw.replace(/[^a-zA-Z0-9]/g, '');

/** The body: gold to dark, lit from the top left, with a soft highlight. */
function OrbBody({ size, eyes }: { size: number; eyes: boolean }) {
  const id = svgId(useId());
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={`b${id}`} cx="38%" cy="32%" rx="68%" ry="68%" fx="38%" fy="32%">
          <Stop offset="0" stopColor={color.orbHighlight} />
          <Stop offset="0.35" stopColor={color.gold} />
          <Stop offset="1" stopColor={color.orbDeep} />
        </RadialGradient>
        <RadialGradient id={`h${id}`} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={color.orbHighlight} stopOpacity={0.7} />
          <Stop offset="1" stopColor={color.orbHighlight} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={50} cy={50} r={BODY_R} fill={`url(#b${id})`} />
      <Ellipse cx={38} cy={27} rx={16} ry={8} fill={`url(#h${id})`} />
      {eyes && (
        <>
          <Rect x={33} y={40} width={10} height={18} rx={5} fill={color.onGold} />
          <Rect x={57} y={40} width={10} height={18} rx={5} fill={color.onGold} />
        </>
      )}
    </Svg>
  );
}

/** The light that turns while the Assistant thinks. */
function TurningLight({ size }: { size: number }) {
  const id = svgId(useId());
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={`t${id}`} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={color.orbHighlight} stopOpacity={0.6} />
          <Stop offset="1" stopColor={color.orbHighlight} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={50} cy={17} rx={15} ry={5} fill={`url(#t${id})`} />
    </Svg>
  );
}

/** The orb, still: beside each of the Assistant's messages. No glow, no motion. */
export function OrbMark({ size = sizes.orbMini }: { size?: number }) {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants">
      <OrbBody size={size} eyes />
    </View>
  );
}

type Props = {
  state: OrbState;
  size: number;
  /** Changing it gives one soft pulse: a proposal is ready. */
  pulseKey?: number;
};

/**
 * The Assistant itself. Animated on the UI thread, and only while its screen is in front and the
 * phone allows motion; otherwise it sits still. Decoration: the words around it carry the state.
 */
export function Orb({ state, size, pulseKey = 0 }: Props) {
  const moving = useMotion();
  const focused = useIsFocused();
  const active = moving && focused;
  const dim = state === 'dim';

  const breath = useSharedValue(1);
  const pulse = useSharedValue(1);
  const glow = useSharedValue(1);
  const blink = useSharedValue(1);
  const look = useSharedValue(0);
  const turn = useSharedValue(0);

  useEffect(() => {
    const all = [breath, glow, blink, look, turn];
    const still = () => {
      all.forEach(cancelAnimation);
      breath.set(1);
      glow.set(1);
      blink.set(1);
      look.set(0);
      turn.set(0);
    };
    still();
    if (!active || dim) return still;

    const half = motion.orb.breathMs / 2;
    const ease = Easing.inOut(Easing.sin);
    const swing = (to: number) => withTiming(to, { duration: half, easing: ease });
    breath.set(withRepeat(withSequence(swing(motion.orb.breathScale), swing(1)), -1));

    if (state === 'thinking') {
      const step = { duration: 600, easing: ease };
      look.set(
        withSequence(
          withTiming(-motion.orb.look, step),
          withRepeat(
            withSequence(
              withDelay(500, withTiming(motion.orb.look, step)),
              withDelay(500, withTiming(-motion.orb.look, step)),
            ),
            -1,
          ),
        ),
      );
      turn.set(withRepeat(withTiming(360, { duration: motion.orb.turnMs, easing: Easing.linear }), -1));
    } else {
      glow.set(withRepeat(withSequence(swing(0.6), swing(1)), -1));
      const shut = motion.orb.blinkMs / 2;
      blink.set(
        withRepeat(
          withSequence(
            withDelay(motion.orb.blinkEveryMs, withTiming(0.1, { duration: shut })),
            withTiming(1, { duration: shut }),
          ),
          -1,
        ),
      );
    }
    return still;
  }, [active, dim, state, breath, glow, blink, look, turn]);

  useEffect(() => {
    if (!pulseKey || !active || dim) return;
    pulse.set(
      withSequence(
        withSpring(motion.orb.pulseScale, motion.spring.standard),
        withSpring(1, motion.spring.standard),
      ),
    );
  }, [pulseKey, active, dim, pulse]);

  const body = useAnimatedStyle(() => ({
    transform: [{ scale: breath.get() * pulse.get() }],
  }));
  const halo = useAnimatedStyle(() => ({
    opacity: glow.get() * (state === 'thinking' ? 1 : 0.8),
    transform: [{ scale: (state === 'thinking' ? 1.08 : 1) * pulse.get() }],
  }));
  const light = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  const eyes = useAnimatedStyle(() => ({
    transform: [{ translateX: look.get() * (size / sizes.orb) }, { scaleY: blink.get() }],
  }));

  const eye = { width: size * EYE.width, height: size * EYE.height, borderRadius: (size * EYE.width) / 2 };

  return (
    <View
      testID={`orb-${state}`}
      accessible={false}
      style={{ width: size, height: size }}>
      {!dim && (
        <Animated.View style={[StyleSheet.absoluteFill, halo]}>
          <Glow spread={size * GLOW_SPREAD} />
        </Animated.View>
      )}
      <Animated.View style={[{ width: size, height: size, opacity: dim ? DIM_OPACITY : 1 }, body]}>
        <OrbBody size={size} eyes={false} />
        {state === 'thinking' && (
          <Animated.View style={[StyleSheet.absoluteFill, light]}>
            <TurningLight size={size} />
          </Animated.View>
        )}
        <Animated.View
          style={[
            styles.eyes,
            { top: size * EYE.top, height: size * EYE.height, gap: size * EYE.gap },
            eyes,
          ]}>
          <View style={[styles.eye, eye]} />
          <View style={[styles.eye, eye]} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  eyes: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center' },
  eye: { backgroundColor: color.onGold },
});
