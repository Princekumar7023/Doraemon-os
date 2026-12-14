/** The picked day's first tasks, each tickable in place, and a "+" for a new one. */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner, Toast } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { CheckCircleIcon, CircleIcon, PlusIcon, WarningCircleIcon } from '@/components/ui/icons';
import { Mascot } from '@/components/ui/Mascot';
import { Press, tick } from '@/components/ui/Press';
import { TintedCard } from '@/components/ui/TintedCard';
import type { Task } from '@/features/tasks/logic';
import { formatDue } from '@/features/tasks/logic';
import { tickPatch, usePutBackTask, useTasks, useToggleTask } from '@/features/tasks/queries';
import { failureText } from '@/lib/errors';
import { color, semantic, size, space } from '@/theme/theme';

import { homeTasks, tasksOn, tasksTitle } from './logic';
import { CardFailed, CardLoading, Stale } from './parts';

/** How many the card shows before it only counts the rest. */
const SHOWN = 3;
const UNDO_MS = 5000;

type Props = {
  today: string;
  /** The day picked in the week strip. */
  day: string;
  /** False when another card on the screen already has the robot. */
  robot?: boolean;
};

export function TasksCard({ today, day, robot = true }: Props) {
  const router = useRouter();
  const list = useTasks('all');
  const toggle = useToggleTask();
  const putBack = usePutBackTask();
  // The repeating task just ticked, as it was, and the date it moved to.
  const [moved, setMoved] = useState<{ task: Task; next: string } | null>(null);
  const title = tasksTitle(day, today);
  const isToday = day === today;

  useEffect(() => {
    if (!moved) return;
    const timer = setTimeout(() => setMoved(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [moved]);

  if (!list.data) {
    if (!list.isError) return <CardLoading testID="home-tasks-loading" />;
    return (
      <CardFailed testID="home-tasks" failed="Kaam load nahi hue." error={list.error} onRetry={() => void list.refetch()} />
    );
  }

  const now = homeTasks(list.data, today);
  const items = isToday
    ? now.open
    : tasksOn(list.data, day).map((task) => ({ task, overdue: false }));
  const nothing = !isToday ? 'Is din koi kaam nahi.' : now.total > 0 ? 'Aaj ke sab kaam ho gaye.' : 'Aaj koi kaam nahi.';

  const tickTask = (task: Task) => {
    // A second tap while "undo" shows would skip a date.
    if (moved?.task.id === task.id) return;
    putBack.reset();
    const patch = tickPatch(task, today);
    tick();
    toggle.mutate(task);
    if ('due_at' in patch) setMoved({ task, next: patch.due_at });
  };
  const newTask = () => router.navigate(isToday ? '/tasks?new=1' : `/tasks?new=1&day=${day}`);

  return (
    <TintedCard tone="tasks" testID="home-tasks">
      <View style={styles.head}>
        <Press
          testID="home-tasks-open"
          accessibilityLabel={`${title}. Tasks kholo`}
          onPress={() => {
            tick();
            router.navigate('/tasks');
          }}
          containerStyle={styles.fill}
          style={styles.open}>
          <CheckCircleIcon size={size.icon} color={semantic.tasks} />
          <AppText variant="heading" accessibilityRole="header" style={styles.fill}>
            {title}
          </AppText>
        </Press>
        <IconButton testID="home-add-task" icon={PlusIcon} label="Naya kaam" onPress={newTask} />
      </View>
      {list.isError && <Stale error={list.error} />}
      {isToday && items.length > 0 && (
        <AppText variant="label" tone="text2">
          {`${items.length} baaki${now.overdue > 0 ? ` · ${now.overdue} overdue` : ''}`}
        </AppText>
      )}

      {items.length === 0 && (
        <View style={styles.empty}>
          {robot && <Mascot mood={isToday && now.total > 0 ? 'celebrating' : 'happy'} size={size.mascotCard} />}
          <AppText style={styles.fill}>{nothing}</AppText>
        </View>
      )}
      {items.slice(0, SHOWN).map(({ task, overdue }) => {
        const done = task.done_at !== null;
        const Mark = done ? CheckCircleIcon : CircleIcon;
        return (
          <View key={task.id} style={styles.row}>
            <Press
              testID={`home-task-tick-${task.id}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: done }}
              accessibilityLabel={task.title}
              onPress={() => tickTask(task)}
              containerStyle={styles.tick}
              style={[styles.tick, styles.middle]}>
              <Mark size={size.icon} color={done ? color.green : color.text2} weight={done ? 'fill' : 'regular'} />
            </Press>
            <View style={styles.fill}>
              <AppText variant="strong" numberOfLines={2} tone={done ? 'text2' : 'text'}>
                {task.title}
              </AppText>
              <View style={styles.meta}>
                {overdue && <WarningCircleIcon size={size.iconSmall} color={color.text} weight="fill" />}
                <AppText variant="caption" tone={overdue ? 'text' : 'text2'} style={styles.shrink}>
                  {`${overdue ? 'Overdue · ' : ''}${formatDue(task.due_at!, today)}`}
                </AppText>
              </View>
            </View>
          </View>
        );
      })}
      {items.length > SHOWN && (
        <Button
          testID="home-tasks-more"
          variant="ghost"
          label={`+${items.length - SHOWN} aur`}
          onPress={() => router.navigate('/tasks')}
        />
      )}
      {moved && (
        <Toast
          action={{
            testID: 'home-undo-repeat',
            label: 'Wapas lo',
            onPress: () => {
              // The task as it was before the tick carries the date to go back to.
              putBack.mutate(moved.task);
              setMoved(null);
            },
          }}>
          {`Ho gaya. Agli baar: ${formatDue(moved.next, today)}`}
        </Toast>
      )}
      {(toggle.isError || putBack.isError) && (
        <Banner flush>
          {failureText(toggle.error ?? putBack.error, 'Change save nahi hua.', 'Change save nahi hua. Internet check karo.')}
        </Banner>
      )}
    </TintedCard>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  open: { minHeight: size.touch, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  empty: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tick: { width: size.touch, height: size.touch },
  middle: { alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
