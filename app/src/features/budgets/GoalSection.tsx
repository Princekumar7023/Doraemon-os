/** The savings goal and how far along it is. */
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatDay } from '@/features/tasks/logic';
import { failureKind, failureText } from '@/lib/errors';
import { useAmounts } from '@/lib/privacy';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import { useGoal, type Goal } from './goal';
import { goalProgress, monthlyNeeded } from './logic';

type Props = {
  onNew: () => void;
  onEdit: (goal: Goal) => void;
  onAdd: (goal: Goal) => void;
};

export function GoalSection({ onNew, onEdit, onAdd }: Props) {
  const query = useGoal();
  const goal = query.data;

  return (
    <View testID="goal" style={styles.section}>
      <AppText variant="heading" accessibilityRole="header">
        Bachat ka goal
      </AppText>
      {query.isError && (
        <>
          <Banner testID="goal-error" flush tone={failureKind(query.error) === 'network' ? 'offline' : 'warning'}>
            {failureText(query.error, 'Goal load nahi hua.', 'Net nahi hai. Goal load nahi hua.')}
          </Banner>
          <Button testID="goal-retry" variant="ghost" label="Phir try karo" onPress={() => void query.refetch()} />
        </>
      )}
      {goal === undefined && !query.isError && <Skeleton testID="goal-loading" />}
      {goal === null && (
        <>
          <AppText tone="text2">Koi goal nahi hai. Kisi cheez ke liye bachana ho to banao.</AppText>
          <Button testID="goal-new" label="Goal banao" onPress={onNew} />
        </>
      )}
      {goal && <Progress goal={goal} onEdit={onEdit} onAdd={onAdd} />}
    </View>
  );
}

function Progress({ goal, onEdit, onAdd }: { goal: Goal } & Omit<Props, 'onNew'>) {
  const today = useToday();
  const money = useAmounts();
  const share = goalProgress(goal.saved, goal.target);
  // Down, so that "100%" means reached.
  const percent = Math.floor(share * 100);
  const figures = `${money.show(goal.saved)} jama, goal ${money.show(goal.target)}`;
  const need = monthlyNeeded(goal, today);
  const advice =
    need.kind === 'done'
      ? 'Goal poora ho gaya.'
      : need.kind === 'no-date'
        ? 'Tareekh lagao to har mahine ka hisaab dikhega.'
        : need.kind === 'passed'
          ? 'Tareekh nikal gayi. Nayi tareekh lagao.'
          : `Har mahine ${money.show(need.amount)} bachao (${need.months} mahine, ${formatDay(goal.target_date!)} tak).`;

  return (
    <>
      <AppText variant="strong">{goal.name}</AppText>
      <AppText accessibilityLabel={money.spoken(figures)}>{figures}</AppText>
      <ProgressBar percent={percent} tone="green" label={`Goal ${percent}% poora`} />
      <AppText variant="label">{`${percent}% poora`}</AppText>
      <AppText variant="caption" tone="text2" accessibilityLabel={money.spoken(advice)}>
        {advice}
      </AppText>
      <Button testID="goal-add" label="Paisa jodo" onPress={() => onAdd(goal)} />
      <Button testID="goal-edit" variant="ghost" label="Goal badlo" onPress={() => onEdit(goal)} />
    </>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: space.xl, paddingTop: space.xxl, gap: space.sm },
});
