/**
 * Home's first card: what matters today in a few sentences, one nudge, and three live chips. The
 * sentences are made once a day and kept; the chips are read from the app's own tables.
 */
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppText } from '@/components/ui/AppText';
import { BigNumber } from '@/components/ui/BigNumber';
import { IconButton } from '@/components/ui/IconButton';
import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CloudSunIcon,
  DropIcon,
  MoonStarsIcon,
  SparkleIcon,
  SunHorizonIcon,
  SunIcon,
  WalletIcon,
  type Icon,
} from '@/components/ui/icons';
import { Press, tick } from '@/components/ui/Press';
import { Ring } from '@/features/home/charts';
import { ringShare } from '@/features/home/logic';
import { TileEnter } from '@/features/home/TileEnter';
import { useAmounts } from '@/lib/privacy';
import { useClock } from '@/lib/useToday';
import { dayPartIST, type DayPart } from '@/theme/dayPart';
import { color, dayTint, motion, radius, size, space, tile, type TileTone } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { isQuiet, spendWord } from './logic';
import { cardStyle, Problem, problemText, Shimmer } from './parts';
import { useBriefing, useDayFacts, type ChipFigures } from './queries';
import type { Briefing } from './validators';

const PARTS: Record<DayPart, { title: string; icon: Icon }> = {
  subah: { title: 'Subah ki briefing', icon: SunHorizonIcon },
  dopahar: { title: 'Dopahar ki briefing', icon: SunIcon },
  shaam: { title: 'Shaam ki briefing', icon: CloudSunIcon },
  raat: { title: 'Raat ki briefing', icon: MoonStarsIcon },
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

  const { title, icon: PartIcon } = PARTS[part];

  return (
    <View testID="home-briefing" style={cardStyle}>
      <View style={styles.header}>
        <View style={[styles.partTile, { backgroundColor: dayTint[part].background }]}>
          <PartIcon size={size.icon} color={dayTint[part].accent} weight="fill" />
        </View>
        <AppText variant="heading" accessibilityRole="header" style={styles.fill}>
          {title}
        </AppText>
        {facts.input !== null && !quiet && (
          <RefreshButton disabled={refresh.isPending || query.isFetching} onPress={() => refresh.mutate()} />
        )}
      </View>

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

      {facts.figures && !quiet && <Chips figures={facts.figures} />}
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
            <AppText accessibilityLabel={money.spoken(shown)}>{shown}</AppText>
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

const count = (value: number) => (Number.isFinite(value) ? String(Math.round(value)) : '—');
const percent = (value: number) => `${count(value)}%`;

function Chips({ figures }: { figures: ChipFigures }) {
  const router = useRouter();
  const money = useAmounts();
  const { open, done, spentToday, usual, drunk, waterGoal } = figures;
  const against = spendWord(spentToday, usual);
  const water = waterGoal > 0 ? Math.round((drunk / waterGoal) * 100) : 0;

  return (
    <View style={styles.chips}>
      <MiniStat
        index={0}
        testID="brief-tasks"
        tone="blue"
        accent="blue"
        icon={CheckCircleIcon}
        share={ringShare(done, done + open)}
        value={open}
        format={count}
        caption="kaam baaki"
        label={`${open} kaam baaki, ${done} ho gaye. Tasks kholo`}
        onPress={() => router.navigate('/tasks')}
      />
      <MiniStat
        index={1}
        testID="brief-money"
        tone="pink"
        accent="pink"
        icon={WalletIcon}
        // Full at a usual day's spending or more.
        share={ringShare(spentToday, usual ?? undefined)}
        value={spentToday}
        format={money.show}
        say={money.say}
        caption={against ? `aaj, ${against}` : 'aaj kharch'}
        label={`Aaj kharch ${money.say(spentToday)}${against ? `, ${against}` : ''}. Money kholo`}
        onPress={() => router.navigate('/money')}
      />
      <MiniStat
        index={2}
        testID="brief-water"
        tone="green"
        accent="blue"
        icon={DropIcon}
        share={ringShare(drunk, waterGoal)}
        value={water}
        format={percent}
        caption="paani"
        label={`Paani ${drunk} / ${waterGoal} ml. Health kholo`}
        onPress={() => router.push('/more/health')}
      />
    </View>
  );
}

type MiniStatProps = {
  index: number;
  testID: string;
  /** The tile's category. */
  tone: TileTone;
  /** The ring's, icon's and figure's colour. */
  accent: 'blue' | 'pink';
  icon: Icon;
  share: number;
  value: number;
  format: (value: number) => string;
  say?: (value: number) => string;
  caption: string;
  label: string;
  onPress: () => void;
};

/** A small live figure with its ring; a tap opens its screen. */
function MiniStat(props: MiniStatProps) {
  const { index, testID, tone, accent, icon: IconShape, share, value, format, say, caption, label, onPress } = props;
  const { fontScale } = useWindowDimensions();
  // With a large font the chips take a line each, or two, rather than squeezing their words.
  const basis = size.briefChip * Math.min(2, Math.max(1, fontScale));
  return (
    <TileEnter index={index} style={{ flexGrow: 1, flexBasis: basis }}>
      <Press
        testID={testID}
        haptic
        accessibilityLabel={label}
        onPress={onPress}
        containerStyle={styles.chipSeat}
        style={[styles.chip, { backgroundColor: tile[tone] }]}>
        <Ring
          testID={`${testID}-ring`}
          share={share}
          tone={accent}
          diameter={size.ring.mini}
          thickness={size.ringStroke.mini}
          label={label}>
          <IconShape size={size.iconSmall} color={color[accent]} />
        </Ring>
        <BigNumber once variant="amount" value={value} format={format} say={say} tone={accent} />
        <AppText variant="caption" style={styles.center}>
          {caption}
        </AppText>
      </Press>
    </TileEnter>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  center: { textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  partTile: {
    width: size.iconTile,
    height: size.iconTile,
    borderRadius: radius.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { gap: space.sm },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.xs },
  quiet: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chipSeat: { flexGrow: 1 },
  chip: {
    flexGrow: 1,
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.md,
    borderRadius: radius.input,
  },
});
