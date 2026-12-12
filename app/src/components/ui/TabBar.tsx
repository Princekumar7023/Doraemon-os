import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, maxFontScale, motion, radius, size, space } from '@/theme/theme';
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

/** The bottom bar, with a yellow pill behind the icon of the tab you are on. */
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
          <Tab key={route.key} title={title} icon={ICONS[route.name] ?? HouseIcon} focused={focused} onPress={press} />
        );
      })}
    </View>
  );
}

type TabProps = { title: string; icon: Icon; focused: boolean; onPress: () => void };

function Tab({ title, icon: IconShape, focused, onPress }: TabProps) {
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
        <IconShape size={size.icon} color={focused ? color.onYellow : color.text2} weight={focused ? 'bold' : 'regular'} />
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
  bar: { flexDirection: 'row', backgroundColor: color.raised, paddingTop: space.sm },
  tab: { flex: 1, minHeight: size.touch, alignItems: 'center', gap: space.xs },
  iconBox: { ...size.tabPill, alignItems: 'center', justifyContent: 'center' },
  pill: { ...StyleSheet.absoluteFill, borderRadius: radius.pill, backgroundColor: color.yellow },
});
