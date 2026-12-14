/**
 * Home's first card: under the hour's scene, what matters today in a short checklist and one
 * action. The words are made once a day and kept.
 */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/IconButton';
import { ArrowClockwiseIcon, ArrowRightIcon, CheckIcon, SparkleIcon } from '@/components/ui/icons';
import { tick } from '@/components/ui/Press';
import { SceneHeader } from '@/components/ui/Scenes';
import { TileEnter } from '@/features/home/TileEnter';
import { useAmounts } from '@/lib/privacy';
import { useClock } from '@/lib/useToday';
import { dayPartIST, type DayPart } from '@/theme/dayPart';
import { color, motion, size, space } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { isQuiet } from './logic';
import { cardStyle, Problem, problemText, Shimmer } from './parts';
import { useBriefing, useDayFacts } from './queries';
import type { Briefing } from './validators';

const TITLES: Record<DayPart, string> = {
  subah: 'Subah ki briefing',
  dopahar: 'Dopahar ki briefing',
  shaam: 'Shaam ki briefing',
  raat: 'Raat ki briefing',
};

const FAILED = 'Briefing load nahi hui.';

const readDayPart = () => dayPartIST();

type Props = {
  today: string;
  /** Told whether this card is showing the robot, so that Home shows only one. */
  onRobot?: (shown: boolean) => void;
};

export function BriefingCard({ today, onRobot }: Props) {
  const part = useClock(readDayPart);
  const facts = useDayFacts(today, part);
  const quiet = facts.input !== null && isQuiet(facts.input);
  const { query, refresh } = useBriefing(today, quiet ? null : facts.input);

  const factsLost = facts.error !== null;
  const failed = !quiet && (factsLost || (query.isError && !query.data));
  useEffect(() => onRobot?.(failed), [failed, onRobot]);

  return (
    <View testID="home-briefing" style={[cardStyle, styles.card]}>
      <SceneHeader part={part}>
        <AppText variant="heading" accessibilityRole="header" style={styles.fill}>
          {TITLES[part]}
        </AppText>
        {facts.input !== null && !quiet && (
          <RefreshButton disabled={refresh.isPending || query.isFetching} onPress={() => refresh.mutate()} />
        )}
      </SceneHeader>
      <View style={styles.body}>

      {factsLost ? (
        <Problem testID="home-briefing" robot error={facts.error} failed={FAILED} onRetry={facts.retry} />
      ) : quiet ? (
        <Quiet />
      ) : query.data ? (
        <Words briefing={query.data} />
      ) : query.isError ? (
        <Problem
          testID="home-briefing"
          robot
          error={query.error}
          failed={FAILED}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <Shimmer testID="home-briefing-loading" />
      )}

      {refresh.isPending && (
        <AppText variant="caption" tone="text2" accessibilityLiveRegion="polite">
          Nayi briefing ban rahi hai...
        </AppText>
      )}
      {refresh.isError && !refresh.isPending && (
        <AppText variant="caption" accessibilityLiveRegion="polite">
          {`Nayi briefing nahi bani. ${problemText(refresh.error, FAILED)}`}
        </AppText>
      )}

      </View>
    </View>
  );
}

/** The sentences fade in one after another; the nudge comes last. */
function Words({ briefing }: { briefing: Briefing }) {
  const money = useAmounts();
  const nudge = money.text(briefing.nudge);
  return (
    <View style={styles.words}>
      {briefing.lines.map((line, index) => {
        const shown = money.text(line);
        return (
          // Keyed by its words, so that a new briefing fades in again.
          <TileEnter key={`${index} ${line}`} index={index + 1} step={motion.daily.lineStepMs}>
            <View style={styles.line}>
              <View style={styles.tickMark}>
                <CheckIcon size={size.iconSmall} color={color.green} weight="bold" />
              </View>
              <AppText accessibilityLabel={money.spoken(shown)} style={styles.shrink}>
                {shown}
              </AppText>
            </View>
          </TileEnter>
        );
      })}
      <TileEnter key={briefing.nudge} index={briefing.lines.length + 1} step={motion.daily.lineStepMs}>
        <View testID="briefing-nudge" style={styles.nudge}>
          <ArrowRightIcon size={size.iconSmall} color={color.gold} weight="bold" />
          <AppText variant="strong" tone="gold" style={styles.shrink} accessibilityLabel={money.spoken(nudge)}>
            {nudge}
          </AppText>
        </View>
      </TileEnter>
    </View>
  );
}

function Quiet() {
  return (
    <View testID="home-briefing-empty" style={styles.quiet}>
      <SparkleIcon size={size.icon} color={color.gold} />
      <View style={styles.fill}>
        <AppText variant="strong">Aaj kuch nahi hai.</AppText>
        <AppText variant="label" tone="text2">
          Ek kaam, kharch ya paani likho, phir yahan briefing banegi.
        </AppText>
      </View>
    </View>
  );
}

/** One turn and a light tap, as it is pressed. */
function RefreshButton({ onPress, disabled }: { onPress: () => void; disabled: boolean }) {
  const moving = useMotion();
  const turn = useSharedValue(0);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return (
    <Animated.View style={spin}>
      <IconButton
        testID="briefing-refresh"
        icon={ArrowClockwiseIcon}
        label="Briefing refresh karo"
        disabled={disabled}
        onPress={() => {
          tick();
          if (moving) {
            turn.set(0);
            turn.set(withTiming(360, { duration: motion.daily.spinMs }));
          }
          onPress();
        }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // The scene runs to the card's edges.
  card: { padding: 0, gap: 0, overflow: 'hidden' },
  body: { padding: space.lg, gap: space.md },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  words: { gap: space.sm },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  tickMark: { paddingTop: space.xs },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.xs },
  quiet: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
});
