/**
 * "Aaj ki khabar" on Home: five headlines in one plain line each, with the source's name; a tap
 * opens the story at the source. Headlines and one-line summaries only, always credited.
 */
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ArrowClockwiseIcon, ArrowSquareOutIcon, NewspaperIcon } from '@/components/ui/icons';
import { IconButton } from '@/components/ui/IconButton';
import { Press, tick } from '@/components/ui/Press';
import { cardStyle, Problem, problemText, Shimmer } from '@/features/daily/parts';
import { useToday } from '@/lib/useToday';
import { color, motion, radius, size, space, stroke, tile } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { useNews } from './queries';
import type { NewsItem } from './validators';

const FAILED = 'Khabar load nahi hui.';

type Props = {
  /** Shows the robot when it cannot load (one robot on a screen). */
  robot?: boolean;
  /** Tells Home whether this card is showing the robot. */
  onRobot?: (shown: boolean) => void;
  /** Show only this many, with a way to the rest. */
  limit?: number;
};

export function NewsCard({ robot = true, onRobot, limit }: Props) {
  const router = useRouter();
  const today = useToday();
  const { query, refresh } = useNews(today);
  const failed = !query.data && query.isError;

  useEffect(() => {
    onRobot?.(failed && robot);
  }, [failed, robot, onRobot]);

  return (
    <View testID="home-news" style={cardStyle}>
      <View style={styles.head}>
        <View style={styles.icon}>
          <NewspaperIcon size={size.icon} color={color.slate} />
        </View>
        <AppText variant="heading" accessibilityRole="header" style={styles.flex}>
          Aaj ki khabar
        </AppText>
        {query.data && (
          <Spin turning={refresh.isPending}>
            <IconButton
              testID="news-refresh"
              icon={ArrowClockwiseIcon}
              label="Nayi khabar lao"
              disabled={refresh.isPending}
              onPress={() => {
                tick();
                refresh.mutate();
              }}
            />
          </Spin>
        )}
      </View>

      {query.data ? (
        <>
          {query.data.items.slice(0, limit).map((item, index) => (
            <Story key={`${index} ${item.link}`} item={item} />
          ))}
          {limit !== undefined && (
            <Button testID="news-all" variant="ghost" label="Sab khabar" onPress={() => router.push('/more/news')} />
          )}
          {refresh.isError && !refresh.isPending && (
            <AppText variant="caption" accessibilityLiveRegion="polite">
              {problemText(refresh.error, 'Nayi khabar nahi aayi. Purani dikh rahi hai.')}
            </AppText>
          )}
          <AppText variant="caption" tone="text2">
            AI ki ek line; poori khabar source par. RSS se.
          </AppText>
        </>
      ) : query.isError ? (
        <Problem testID="home-news" error={query.error} failed={FAILED} robot={robot} onRetry={() => void query.refetch()} />
      ) : (
        <Shimmer testID="home-news-loading" />
      )}
    </View>
  );
}

function Story({ item }: { item: NewsItem }) {
  const [broken, setBroken] = useState(false);
  return (
    <Press
      testID="news-item"
      accessibilityRole="link"
      accessibilityLabel={`${item.line}. ${item.source}. Kholne ke liye tap karo.`}
      onPress={() => Linking.openURL(item.link).catch(() => setBroken(true))}
      style={styles.story}>
      <View style={styles.flex}>
        <AppText>{item.line}</AppText>
        <View style={styles.meta}>
          <View style={styles.chip}>
            <AppText variant="caption">{item.source}</AppText>
          </View>
          {broken && (
            <AppText variant="caption" tone="gold">
              Khul nahi paaya.
            </AppText>
          )}
        </View>
      </View>
      <ArrowSquareOutIcon size={size.iconSmall} color={color.text2} />
    </Press>
  );
}

/** One turn of the refresh icon while new news is fetched. Still under reduce motion. */
function Spin({ turning, children }: { turning: boolean; children: ReactNode }) {
  const moving = useMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (moving && turning) {
      turn.set(0);
      turn.set(withTiming(1, { duration: motion.daily.spinMs }));
    }
  }, [moving, turning, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: {
    width: size.sourceTile,
    height: size.sourceTile,
    borderRadius: radius.input,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tile.slate,
  },
  flex: { flex: 1 },
  story: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: size.touch,
    paddingVertical: space.sm,
    borderTopWidth: stroke.divider,
    borderTopColor: color.border,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: stroke.divider,
    borderColor: color.border,
    backgroundColor: color.raised,
  },
});
