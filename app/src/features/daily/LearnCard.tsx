/** One "learn something new" a day, and another on request. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { withTiming, type EntryAnimationsValues, type ExitAnimationsValues } from 'react-native-reanimated';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import {
  ArrowRightIcon,
  BookOpenIcon,
  CoinsIcon,
  CpuIcon,
  FlaskIcon,
  HeartbeatIcon,
  LightbulbIcon,
  LightningIcon,
  type Icon,
} from '@/components/ui/icons';
import { tick } from '@/components/ui/Press';
import { useToday } from '@/lib/useToday';
import { color, motion, radius, size, space, stroke, tile } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { sentenceCase } from './logic';
import { cardStyle, Problem, problemText, Shimmer } from './parts';
import { useLearnCard } from './queries';
import type { LearnCard as Card } from './validators';

const FAILED = 'Card load nahi hua.';

const TOPIC_ICONS: [RegExp, Icon][] = [
  [/tech|\bai\b|computer|code|internet/i, CpuIcon],
  [/money|paisa|financ|invest|bank|tax/i, CoinsIcon],
  [/health|sehat|body|food|sleep|fitness/i, HeartbeatIcon],
  [/product|habit|focus|time/i, LightningIcon],
  [/science|space|vigyan|nature/i, FlaskIcon],
  [/history|book|language/i, BookOpenIcon],
];

export const topicIcon = (topic: string): Icon =>
  TOPIC_ICONS.find(([pattern]) => pattern.test(topic))?.[1] ?? LightbulbIcon;

/** "Aur ek": the new card comes in from the right... */
function fromRight(_values: EntryAnimationsValues) {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ translateX: motion.daily.swap }] },
    animations: {
      opacity: withTiming(1, { duration: motion.daily.swapMs }),
      transform: [{ translateX: withTiming(0, { duration: motion.daily.swapMs }) }],
    },
  };
}

/** ...as the old one leaves to the left. */
function toLeft(_values: ExitAnimationsValues) {
  'worklet';
  return {
    initialValues: { opacity: 1, transform: [{ translateX: 0 }] },
    animations: {
      opacity: withTiming(0, { duration: motion.daily.swapMs }),
      transform: [{ translateX: withTiming(-motion.daily.swap, { duration: motion.daily.swapMs }) }],
    },
  };
}

export function LearnCard() {
  const today = useToday();
  const moving = useMotion();
  const { query, refresh } = useLearnCard(today);
  // The first card arrives with its tile; only a swapped one slides in.
  const [swapped, setSwapped] = useState(false);
  const card = query.data?.card;

  const another = () => {
    tick();
    setSwapped(true);
    refresh.mutate();
  };

  return (
    <View testID="home-learn" style={cardStyle}>
      <AppText variant="caption" tone="text2">
        Din ka card
      </AppText>

      {card ? (
        <>
          <View style={styles.window}>
            <Animated.View
              key={card.title}
              entering={moving && swapped ? fromRight : undefined}
              exiting={moving ? toLeft : undefined}>
              <Words card={card} />
            </Animated.View>
          </View>
          <Button
            testID="learn-more"
            variant="ghost"
            icon={ArrowRightIcon}
            label={refresh.isPending ? 'Soch raha hoon...' : 'Aur ek'}
            busy={refresh.isPending}
            onPress={another}
          />
          {refresh.isError && !refresh.isPending && (
            <AppText variant="caption" accessibilityLiveRegion="polite">
              {problemText(refresh.error, 'Naya card nahi bana.')}
            </AppText>
          )}
        </>
      ) : query.isError ? (
        <Problem testID="home-learn" error={query.error} failed={FAILED} onRetry={() => void query.refetch()} />
      ) : (
        <Shimmer testID="home-learn-loading" />
      )}
    </View>
  );
}

function Words({ card }: { card: Card }) {
  const IconShape = topicIcon(card.topic);
  return (
    <View style={styles.words}>
      <View style={styles.head}>
        <View style={styles.picture}>
          <IconShape size={size.topicIcon} color={color.teal} />
        </View>
        <View style={styles.topic}>
          <AppText variant="label">{card.topic}</AppText>
        </View>
      </View>
      <AppText variant="cardTitle" accessibilityRole="header">
        {sentenceCase(card.title)}
      </AppText>
      {card.lines.map((line, index) => (
        <AppText key={`${index} ${line}`}>{line}</AppText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // The sliding cards stay inside this one.
  window: { overflow: 'hidden' },
  words: { gap: space.sm },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
  picture: {
    width: size.topicTile,
    height: size.topicTile,
    borderRadius: radius.input,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tile.teal,
  },
  topic: {
    flexShrink: 1,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: stroke.divider,
    borderColor: color.border,
    backgroundColor: color.raised,
  },
});
