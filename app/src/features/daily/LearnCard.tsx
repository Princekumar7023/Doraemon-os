/** One "learn something new" a day, and another on request. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { withTiming, type EntryAnimationsValues, type ExitAnimationsValues } from 'react-native-reanimated';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { ArrowRightIcon, BookmarkSimpleIcon, type Icon } from '@/components/ui/icons';
import { tick } from '@/components/ui/Press';
import { useToday } from '@/lib/useToday';
import { color, motion, radius, space, stroke } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { sentenceCase } from './logic';
import { cardStyle, Problem, problemText, Shimmer } from './parts';
import { useLearnCard } from './queries';
import { toggleSavedCard, useSavedCards } from './savedCards';
import { TopicArt } from './TopicArt';
import { TOPICS, topicIcon, type TopicId } from './topics';
import type { LearnCard as Card } from './validators';

const FAILED = 'Card load nahi hua.';

export { topicIcon };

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

/** The day's card, or with `topic` that topic's card of the day. */
export function LearnCard({ topic }: { topic?: TopicId }) {
  const today = useToday();
  const moving = useMotion();
  const { query, refresh } = useLearnCard(today, topic);
  const testID = topic ? 'learn-topic-card' : 'home-learn';
  const chosen = TOPICS.find((one) => one.id === topic);
  // The first card arrives with its tile; only a swapped one slides in.
  const [swapped, setSwapped] = useState(false);
  const card = query.data?.card;

  const another = () => {
    tick();
    setSwapped(true);
    refresh.mutate();
  };

  return (
    <View testID={testID} style={cardStyle}>
      <AppText variant="caption" tone="text2">
        {chosen ? `${chosen.label} ka card` : 'Din ka card'}
      </AppText>

      {card ? (
        <>
          <View style={styles.window}>
            <Animated.View
              key={card.title}
              entering={moving && swapped ? fromRight : undefined}
              exiting={moving ? toLeft : undefined}>
              <Words card={card} icon={chosen?.icon} />
            </Animated.View>
          </View>
          <Button
            testID={topic ? 'learn-topic-more' : 'learn-more'}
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
        <Problem testID={testID} error={query.error} failed={FAILED} onRetry={() => void query.refetch()} />
      ) : (
        <Shimmer testID={`${testID}-loading`} />
      )}
    </View>
  );
}

/** A card's words under its drawing, with the button that keeps it. */
export function Words({ card, icon }: { card: Card; icon?: Icon }) {
  const saved = useSavedCards().some((one) => one.title === card.title);
  return (
    <View style={styles.words}>
      <TopicArt testID="topic-art" icon={icon ?? topicIcon(card.topic)} />
      <View style={styles.head}>
        <View style={styles.topic}>
          <AppText variant="label">{card.topic}</AppText>
        </View>
        <View style={styles.spacer} />
        <IconButton
          testID="learn-save"
          icon={BookmarkSimpleIcon}
          filled={saved}
          label={saved ? 'Saved se hatao' : 'Card save karo'}
          onPress={() => {
            tick();
            toggleSavedCard(card);
          }}
        />
      </View>
      <CardText card={card} />
    </View>
  );
}

export function CardText({ card }: { card: Card }) {
  return (
    <>
      <AppText variant="cardTitle" accessibilityRole="header">
        {sentenceCase(card.title)}
      </AppText>
      {card.lines.map((line, index) => (
        <AppText key={`${index} ${line}`}>{line}</AppText>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  // The sliding cards stay inside this one.
  window: { overflow: 'hidden' },
  words: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  spacer: { flex: 1 },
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
