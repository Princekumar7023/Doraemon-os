import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, maxFontScale, motion, radius, size, space, stroke } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { AppText } from './AppText';
import { ChatIcon, CheckCircleIcon, HouseIcon, SquaresFourIcon, WalletIcon, type Icon } from './icons';
import { tick } from './Press';

const ICONS: Record<string, Icon> = {
  index: HouseIcon,
  tasks: CheckCircleIcon,
  money: WalletIcon,
  assistant: ChatIcon,
  more: SquaresFourIcon,
};

/** The bottom bar: matte, with a gold pill behind the icon of the tab you are on. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: space.sm + insets.bottom }]} accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const title = descriptors[route.key].options.title ?? route.name;
        const focused = state.index === index;
        const press = () => {
          tick();
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Tab
            key={route.key}
            title={title}
            icon={ICONS[route.name] ?? HouseIcon}
            face={route.name === 'assistant'}
            focused={focused}
            onPress={press}
          />
        );
      })}
    </View>
  );
}

/**
 * The robot's face for the Assistant tab: a close crop for the selected tab (from
 * assets/mascot/icon.png) and, unselected, the whole head (from happy.png), because the crop's flat
 * bottom edge would show on the bar. Each require sits directly in its own `try`, so a missing
 * picture leaves the line icon instead of breaking the build.
 */
function faceSources(): Record<'selected' | 'idle', ImageSourcePropType> | null {
  let selected: ImageSourcePropType | null = null;
  let idle: ImageSourcePropType | null = null;
  try {
    selected = require('../../../assets/mascot/tab-face.png');
  } catch {}
  try {
    idle = require('../../../assets/mascot/tab-face-idle.png');
  } catch {}
  return selected && idle ? { selected, idle } : null;
}
const FACE = faceSources();

/** On the gold pill the face sits on a dark backing, so its cream and yellow stay clear. */
function Face({ focused }: { focused: boolean }) {
  const image = (
    <Image
      testID="assistant-face"
      source={focused ? FACE!.selected : FACE!.idle}
      accessible={false}
      importantForAccessibility="no"
      fadeDuration={0}
      resizeMode="contain"
      style={focused ? styles.face : styles.faceIdle}
    />
  );
  return focused ? (
    <View testID="assistant-face-backing" style={styles.faceBacking}>
      {image}
    </View>
  ) : (
    <View style={styles.faceDim}>{image}</View>
  );
}

type TabProps = { title: string; icon: Icon; focused: boolean; onPress: () => void; face?: boolean };

function Tab({ title, icon: IconShape, focused, onPress, face }: TabProps) {
  const moving = useMotion();
  const shown = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    const to = focused ? 1 : 0;
    shown.set(moving ? withSpring(to, motion.spring.fast) : to);
  }, [focused, moving, shown]);

  const pill = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ scaleX: 0.5 + shown.get() / 2 }],
  }));

  return (
    <Pressable
      testID={`tab-${title}`}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={title}
      onPress={onPress}
      style={styles.tab}>
      <View style={styles.iconBox}>
        <Animated.View style={[styles.pill, pill]} />
        {face && FACE ? (
          <Face focused={focused} />
        ) : (
          <IconShape size={size.icon} color={focused ? color.onGold : color.text2} weight={focused ? 'bold' : 'regular'} />
        )}
      </View>
      <AppText
        variant="caption"
        tone={focused ? 'text' : 'text2'}
        numberOfLines={1}
        maxFontSizeMultiplier={maxFontScale.tab}>
        {title}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: color.surface,
    borderTopWidth: stroke.divider,
    borderTopColor: color.border,
    paddingTop: space.sm,
  },
  tab: { flex: 1, minHeight: size.touch, alignItems: 'center', gap: space.xs },
  iconBox: { ...size.tabPill, alignItems: 'center', justifyContent: 'center' },
  pill: { ...StyleSheet.absoluteFill, borderRadius: radius.pill, backgroundColor: color.gold },
  face: { width: size.tabFace.width, height: size.tabFace.height },
  faceIdle: { width: size.tabFaceIdle.width, height: size.tabFaceIdle.height },
  faceBacking: {
    paddingHorizontal: space.xs,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: color.onGold,
  },
  // Dimmed like the line icons beside it.
  faceDim: { opacity: 0.6 },
});
