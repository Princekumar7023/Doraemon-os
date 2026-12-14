/** Home's category cards. Each loads, fails and retries on its own, so one cannot take down another. */
import { useRouter } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BigNumber } from '@/components/ui/BigNumber';
import { Button } from '@/components/ui/Button';
import {
  CaretRightIcon,
  CheckCircleIcon,
  DropIcon,
  FlameIcon,
  LockSimpleIcon,
  LightbulbIcon,
  NoteIcon,
  ReceiptIcon,
  TimerIcon,
  WalletIcon,
  WarningCircleIcon,
  WifiSlashIcon,
  type Icon,
} from '@/components/ui/icons';
import { Mascot } from '@/components/ui/Mascot';
import { Tile } from '@/components/ui/Tile';
import { sortBills, whenWords } from '@/features/bills/logic';
import { useBills } from '@/features/bills/queries';
import { OVERALL, percentUsed } from '@/features/budgets/logic';
import { limitOf, useBudgets } from '@/features/budgets/queries';
import { DEFAULT_GOALS, sumToday } from '@/features/health/logic';
import { useGoals, useMealLogs, useWaterLogs } from '@/features/health/queries';
import { Celebration } from '@/features/habits/Celebration';
import { habitIcon } from '@/features/habits/icons';
import { activeStats, daySummary, situationOf } from '@/features/habits/logic';
import { pickLine } from '@/features/habits/motivation';
import { HabitChip } from '@/features/habits/parts';
import { useHabitLogs, useHabits } from '@/features/habits/queries';
import { useTicking } from '@/features/habits/useTicking';
import { monthTotals } from '@/features/money/logic';
import { useTransactions } from '@/features/money/queries';
import { cut, noteName } from '@/features/notes/logic';
import { useNotes } from '@/features/notes/queries';
import { formatDue } from '@/features/tasks/logic';
import { useSuggestions } from '@/features/suggestions/queries';
import { useTasks } from '@/features/tasks/queries';
import { failureKind, failureText } from '@/lib/errors';
import { useAmounts } from '@/lib/privacy';
import { color, maxFontScale, radius, size, space, stroke, type TileTone } from '@/theme/theme';

import { Ring, SpendBars } from './charts';
import { dailySpend, homeTasks, lastDays, ringShare } from './logic';

/** How many tasks and notes a card shows before it just counts the rest. */
const TASKS_SHOWN = 4;
const NOTES_SHOWN = 2;
/** Enough of a note for one line. */
const PREVIEW = 100;

type CardProps = { today: string };

export function TodayTasksCard({ today, robot = true }: CardProps & { robot?: boolean }) {
  const router = useRouter();
  const scale = useChartScale();
  const list = useTasks('all');

  if (!list.data) {
    if (!list.isError) return <CardLoading testID="home-tasks-loading" />;
    return (
      <CardFailed
        testID="home-tasks"
        icon={CheckCircleIcon}
        tone="blue"
        title="Aaj ke kaam"
        failed="Kaam load nahi hue."
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    );
  }

  const { open, overdue, done, total } = homeTasks(list.data, today);
  return (
    <Tile tone="blue" testID="home-tasks" onPress={() => router.navigate('/tasks')}>
      <CardHeader icon={CheckCircleIcon} tone="blue" title="Aaj ke kaam" />
      {list.isError && <Stale error={list.error} />}

      {(open.length > 0 || total > 0) && (
        <View style={styles.summary}>
          <AppText variant="label" tone="text2" style={styles.fill}>
            {open.length > 0 &&
              `${open.length} baaki${overdue > 0 ? ` · ${overdue} overdue` : ''}`}
          </AppText>
          {total > 0 && (
            <Ring
              testID="task-ring"
              share={ringShare(done, total)}
              tone="blue"
              diameter={size.ring.small * scale}
              thickness={size.ringStroke.small}
              label={`Aaj ke ${total} kaam mein se ${done} ho gaye`}>
              <AppText
                variant="caption"
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={maxFontScale.chart}>
                {`${done}/${total}`}
              </AppText>
            </Ring>
          )}
        </View>
      )}

      {open.length === 0 && (
        <View style={styles.empty}>
          {robot && <Mascot mood={total > 0 ? 'celebrating' : 'happy'} size={size.mascotCard} />}
          <AppText style={styles.fill}>
            {total > 0 ? 'Aaj ke sab kaam ho gaye.' : 'Aaj koi kaam nahi.'}
          </AppText>
        </View>
      )}
      {open.slice(0, TASKS_SHOWN).map(({ task, overdue: late }) => (
        <View key={task.id} style={styles.item}>
          <AppText variant="strong" numberOfLines={2}>
            {task.title}
          </AppText>
          <View style={styles.meta}>
            {late && <WarningCircleIcon size={size.iconSmall} color={color.text} weight="fill" />}
            <AppText variant="caption" tone={late ? 'text' : 'text2'} style={styles.shrink}>
              {`${late ? 'Overdue · ' : ''}${formatDue(task.due_at!, today)}`}
            </AppText>
          </View>
        </View>
      ))}
      {open.length > TASKS_SHOWN && (
        <AppText variant="label" tone="text2">{`+${open.length - TASKS_SHOWN} aur`}</AppText>
      )}
    </Tile>
  );
}

export function HabitsCard({ today, robot = true }: CardProps & { robot?: boolean }) {
  const router = useRouter();
  const scale = useChartScale();
  const habits = useHabits();
  const logs = useHabitLogs();
  const ticking = useTicking(today);

  if (!habits.data || !logs.data) {
    const error = habits.error ?? logs.error;
    if (!error) return <CardLoading testID="home-habits-loading" />;
    return (
      <CardFailed
        testID="home-habits"
        icon={FlameIcon}
        tone="purple"
        title="Habits"
        failed="Habits load nahi hue."
        error={error}
        onRetry={() => {
          void habits.refetch();
          void logs.refetch();
        }}
      />
    );
  }

  const stats = activeStats(habits.data, logs.data, today);
  const { total, done, bestCurrent } = daySummary(stats);
  const stale = habits.error ?? logs.error;
  return (
    <Tile
      tone="purple"
      testID="home-habits"
      onPress={() => router.push('/more/habits')}
      // Outside the button, so that each habit can be ticked on its own.
      detail={
        <>
          {stats.length > 0 && (
            <View style={styles.chips}>
              {stats.map((one) => (
                <HabitChip
                  key={one.habit.id}
                  testID={`home-tick-${one.habit.id}`}
                  icon={habitIcon(one.habit.icon)}
                  name={one.habit.name}
                  done={one.doneToday}
                  onPress={() => ticking.toggle(one, stats)}
                />
              ))}
            </View>
          )}
          <Button
            testID="home-focus"
            variant="ghost"
            icon={TimerIcon}
            label="Focus timer"
            onPress={() => router.push('/more/focus')}
          />
        </>
      }>
      <CardHeader icon={FlameIcon} tone="purple" title="Habits" />
      {stale && <Stale error={stale} />}
      {total === 0 ? (
        <View style={styles.empty}>
          {robot && <Mascot mood="happy" size={size.mascotCard} />}
          <AppText style={styles.fill}>Pehli habit banao</AppText>
        </View>
      ) : (
        <>
          <View style={styles.summary}>
            <View
              style={styles.streak}
              accessible
              accessibilityLabel={`${bestCurrent} din ka streak`}>
              <FlameIcon size={size.icon} color={color.gold} weight="fill" />
              <AppText variant="amount">{`${bestCurrent} din`}</AppText>
            </View>
            <View>
              <Ring
                testID="home-habit-ring"
                share={ringShare(done, total)}
                tone="purple"
                diameter={size.ring.small * scale}
                thickness={size.ringStroke.small}
                label={`Aaj ${total} mein se ${done} habits ho gayi`}>
                <AppText
                  variant="caption"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  maxFontSizeMultiplier={maxFontScale.chart}>
                  {`${done}/${total}`}
                </AppText>
              </Ring>
              <Celebration run={ticking.burst} />
            </View>
          </View>
          <AppText testID="home-motivation" variant="label">
            {pickLine(situationOf(stats, today), today)}
          </AppText>
        </>
      )}
      {ticking.error && (
        <AppText variant="caption">Tick save nahi hua. Internet check karo.</AppText>
      )}
    </Tile>
  );
}

export function TodaySpendCard({ today }: CardProps) {
  const router = useRouter();
  const list = useTransactions();
  const budgets = useBudgets();
  const money = useAmounts();
  // An extra on this card: nothing is shown while the bills are unknown.
  const bills = useBills().data;
  const bill = bills && sortBills(bills)[0];
  const next = bill && `${bill.name} · ${whenWords(bill.due_on, today)}`;

  if (!list.data) {
    if (!list.isError) return <CardLoading testID="home-money-loading" />;
    return (
      <CardFailed
        testID="home-money"
        icon={WalletIcon}
        tone="pink"
        title="Kharcha"
        failed="Kharcha load nahi hua."
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    );
  }

  const days = lastDays(today);
  const amounts = dailySpend(list.data, days);
  const month = monthTotals(list.data, today.slice(0, 7)).expense;
  // Nothing without a whole-month budget, or while it is unknown.
  const used = percentUsed(month, limitOf(budgets.data, OVERALL));
  return (
    <Tile
      tone="pink"
      testID="home-money"
      onPress={() => router.navigate('/money')}
      // Outside the button, so that a screen reader can stop on each day.
      detail={
        <>
          <SpendBars days={days} amounts={amounts} today={today} />
          {amounts.every((amount) => amount === 0) && (
            <AppText variant="label" tone="text2">
              Pichhle 7 din mein koi kharch nahi.
            </AppText>
          )}
        </>
      }>
      <CardHeader icon={WalletIcon} tone="pink" title="Kharcha" />
      {list.isError && <Stale error={list.error} />}
      <View>
        <AppText variant="label" tone="text2">
          Aaj
        </AppText>
        <BigNumber once value={amounts[amounts.length - 1]} format={money.show} say={money.say} tone="pink" />
      </View>
      <View style={styles.month}>
        <AppText variant="label" tone="text2">
          Is mahine
        </AppText>
        <BigNumber once variant="amount" value={month} format={money.show} say={money.say} tone="pink" />
      </View>
      {used !== null && <AppText variant="label">{`${used}% of budget used`}</AppText>}
      {next && (
        <View testID="home-next-bill" accessible accessibilityLabel={`Agla bill: ${next}`} style={styles.billChip}>
          <ReceiptIcon size={size.iconSmall} color={color.text} />
          <AppText variant="caption" numberOfLines={2} style={styles.shrink}>
            {next}
          </AppText>
        </View>
      )}
    </Tile>
  );
}

export function WaterCaloriesCard({ today }: CardProps) {
  const router = useRouter();
  const water = useWaterLogs(today);
  const meals = useMealLogs(today);
  const goals = useGoals();

  const refetch = () => {
    void water.refetch();
    void meals.refetch();
    void goals.refetch();
  };

  // Missing goals do not hide what was drunk and eaten: the defaults stand in.
  const goal = goals.data ?? (goals.isError ? DEFAULT_GOALS : undefined);
  if (!water.data || !meals.data || !goal) {
    const lost = [water, meals].find((query) => query.isError && !query.data);
    if (!lost) return <CardLoading testID="home-health-loading" />;
    return (
      <CardFailed
        testID="home-health"
        icon={DropIcon}
        tone="green"
        title="Health"
        failed="Health load nahi hua."
        error={lost.error}
        onRetry={refetch}
      />
    );
  }

  const drunk = sumToday(water.data, (row) => row.ml, today);
  const eaten = sumToday(meals.data, (row) => row.calories, today);
  const stale = water.error ?? meals.error ?? (goals.data ? goals.error : null);
  return (
    <Tile tone="green" testID="home-health" onPress={() => router.push('/more/health')}>
      <CardHeader icon={DropIcon} tone="green" title="Health" />
      {stale && <Stale error={stale} />}
      <View style={styles.rings}>
        <GoalRing
          testID="water-ring"
          label="Paani"
          unit="ml"
          total={drunk}
          goal={goal.water_goal_ml}
          word={drunk >= goal.water_goal_ml ? 'Goal poora' : null}
        />
        <GoalRing
          testID="calorie-ring"
          label="Calories"
          unit="kcal"
          total={eaten}
          goal={goal.calorie_goal}
          word={eaten > goal.calorie_goal ? 'Goal se zyada' : null}
        />
      </View>
      {water.data.length === 0 && meals.data.length === 0 && (
        <AppText variant="label" tone="text2">
          Aaj abhi kuch log nahi hua.
        </AppText>
      )}
      {!goals.data && (
        <AppText variant="caption" tone="text2">
          Goal load nahi hue, default dikh rahe hain.
        </AppText>
      )}
    </Tile>
  );
}

export function NotesCard() {
  const router = useRouter();
  const list = useNotes();

  if (!list.data) {
    if (!list.isError) return <CardLoading testID="home-notes-loading" />;
    return (
      <CardFailed
        testID="home-notes"
        icon={NoteIcon}
        tone="yellow"
        title="Notes"
        failed="Notes load nahi hue."
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    );
  }

  return (
    <Tile tone="yellow" testID="home-notes" onPress={() => router.push('/more/notes')}>
      <CardHeader icon={NoteIcon} tone="yellow" title="Notes" />
      {list.isError && <Stale error={list.error} />}
      {list.data.length === 0 && (
        <AppText variant="label" tone="text2">
          Abhi koi note nahi. + se likho.
        </AppText>
      )}
      {list.data.slice(0, NOTES_SHOWN).map((note) => (
        <View key={note.id} style={styles.item}>
          <View style={styles.meta}>
            {note.locked && <LockSimpleIcon size={size.iconSmall} color={color.yellow} weight="fill" />}
            <AppText variant="strong" numberOfLines={1} style={styles.shrink}>
              {noteName(note)}
            </AppText>
          </View>
          {/* A locked note's text is never drawn here. */}
          {!note.locked && note.title !== '' && note.body !== '' && (
            <AppText variant="caption" tone="text2" numberOfLines={1}>
              {cut(note.body, PREVIEW)}
            </AppText>
          )}
        </View>
      ))}
    </Tile>
  );
}

/** What the mails, shares and calendar suggest: how many are open, and the newest one. */
export function SuggestionsCard() {
  const router = useRouter();
  const list = useSuggestions();

  if (!list.data) {
    if (!list.isError) return <CardLoading testID="home-suggestions-loading" />;
    return (
      <CardFailed
        testID="home-suggestions"
        icon={LightbulbIcon}
        tone="slate"
        title="Suggestions"
        failed="Suggestions load nahi hue."
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    );
  }

  const [newest] = list.data;
  return (
    <Tile tone="slate" testID="home-suggestions" onPress={() => router.push('/more/suggestions')}>
      <CardHeader icon={LightbulbIcon} tone="slate" title="Suggestions" />
      {list.isError && <Stale error={list.error} />}
      {newest ? (
        <View style={styles.summary}>
          <BigNumber
            once
            variant="amount"
            value={list.data.length}
            format={(count) => String(Math.round(count))}
            say={(count) => `${Math.round(count)} suggestions`}
            tone="slate"
          />
          <AppText variant="strong" numberOfLines={2} style={styles.shrink}>
            {newest.title}
          </AppText>
        </View>
      ) : (
        <AppText variant="label" tone="text2">
          Abhi koi suggestion nahi. Mail ya share se yahan aayenge.
        </AppText>
      )}
    </Tile>
  );
}

/** Rings grow with the phone's font size, up to a point, so their figures stay inside. */
function useChartScale(): number {
  const { fontScale } = useWindowDimensions();
  return Math.min(maxFontScale.chart, Math.max(1, fontScale));
}

type GoalRingProps = {
  testID: string;
  label: string;
  unit: string;
  total: number;
  goal: number;
  /** A word about having reached or passed the goal. */
  word: string | null;
};

const whole = (value: number) => (Number.isFinite(value) ? String(Math.round(value)) : '—');

function GoalRing({ testID, label, unit, total, goal, word }: GoalRingProps) {
  const scale = useChartScale();
  return (
    <View style={styles.goal}>
      <Ring
        testID={testID}
        share={ringShare(total, goal)}
        tone="green"
        diameter={size.ring.large * scale}
        thickness={size.ringStroke.large}
        label={`${label}: ${total} / ${goal} ${unit}`}>
        <BigNumber
          once
          variant="amount"
          value={total}
          format={whole}
          tone="green"
          maxFontSizeMultiplier={maxFontScale.chart}
        />
        <AppText
          variant="caption"
          tone="text2"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={maxFontScale.chart}>
          {`/ ${goal} ${unit}`}
        </AppText>
      </Ring>
      <AppText variant="label">{label}</AppText>
      {word && (
        <AppText variant="caption" tone="text2">
          {word}
        </AppText>
      )}
    </View>
  );
}

function CardHeader({ icon: IconShape, tone, title }: { icon: Icon; tone: TileTone; title: string }) {
  return (
    <View style={styles.header}>
      <IconShape size={size.icon} color={color[tone]} />
      <AppText variant="heading" style={styles.fill}>
        {title}
      </AppText>
      <CaretRightIcon size={size.iconSmall} color={color.text2} />
    </View>
  );
}

const isOffline = (error: unknown) => failureKind(error) === 'network';

/** The card still shows what it had; this says that it could not be checked again. */
function Stale({ error }: { error: unknown }) {
  const IconShape = isOffline(error) ? WifiSlashIcon : WarningCircleIcon;
  return (
    <View style={styles.meta}>
      <IconShape size={size.iconSmall} color={color.text} />
      <AppText variant="caption" style={styles.shrink}>
        {isOffline(error)
          ? 'Net nahi hai, purana data dikh raha hai.'
          : 'Refresh nahi hua, purana data dikh raha hai.'}
      </AppText>
    </View>
  );
}

/** A still shape in the card's place: nothing on Home loops. */
function CardLoading({ testID }: { testID: string }) {
  return (
    <View testID={testID} accessible accessibilityLabel="Load ho raha hai" style={styles.plain}>
      <View style={[styles.line, styles.short]} />
      <View style={styles.block} />
      <View style={styles.line} />
    </View>
  );
}

type CardFailedProps = {
  testID: string;
  icon: Icon;
  tone: TileTone;
  title: string;
  failed: string;
  error: unknown;
  onRetry: () => void;
};

/**
 * Nothing to show. It sits on the plain surface, not the coloured tile: the outline of the retry
 * button reads there on every card.
 */
function CardFailed({ testID, icon: CategoryIcon, tone, title, failed, error, onRetry }: CardFailedProps) {
  const IconShape = isOffline(error) ? WifiSlashIcon : WarningCircleIcon;
  return (
    <View testID={`${testID}-error`} style={styles.plain}>
      <View style={styles.header}>
        <CategoryIcon size={size.icon} color={color[tone]} />
        <AppText variant="heading" style={styles.fill}>
          {title}
        </AppText>
      </View>
      <View style={styles.meta}>
        <IconShape size={size.icon} color={color.gold} />
        <AppText variant="label" style={styles.shrink}>
          {failureText(error, failed, `Net nahi hai. ${failed}`)}
        </AppText>
      </View>
      <Button testID={`${testID}-retry`} variant="ghost" label="Phir try karo" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  billChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: stroke.control,
    borderColor: color.border,
  },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  streak: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  empty: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  item: { paddingTop: space.sm },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  month: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.md },
  // The two rings sit side by side, and one goes under the other when there is no room.
  rings: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-evenly',
    gap: space.md,
    paddingTop: space.sm,
  },
  goal: { alignItems: 'center', gap: space.xs },
  plain: {
    padding: space.xl,
    gap: space.md,
    borderRadius: radius.card,
    borderWidth: stroke.divider,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  line: { height: space.md, borderRadius: radius.pill, backgroundColor: color.raised },
  short: { width: '45%' },
  block: { height: size.touch, borderRadius: radius.input, backgroundColor: color.raised },
});
