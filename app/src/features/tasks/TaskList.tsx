import { Alert, FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { IconButton } from '@/components/ui/IconButton';
import { CheckIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from '@/components/ui/icons';
import type { Mood } from '@/components/ui/Mascot';
import { Row } from '@/components/ui/Row';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { failureKind, failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, radius, size, space, stroke } from '@/theme/theme';

import { formatDue, PRIORITY_LABELS, type Task, type TaskFilter } from './logic';
import { useDeleteTask, useTasks, useToggleTask } from './queries';

const FILTERS: { value: TaskFilter; label: string; empty: string; mascot: Mood }[] = [
  { value: 'today', label: 'Today', empty: 'Aaj ka koi kaam baaki nahi.', mascot: 'happy' },
  { value: 'all', label: 'All', empty: 'Abhi koi task nahi hai.', mascot: 'sleepy' },
  { value: 'done', label: 'Done', empty: 'Abhi kuch done nahi hua.', mascot: 'thinking' },
];

type Props = {
  filter: TaskFilter;
  onFilterChange: (filter: TaskFilter) => void;
  onAdd: () => void;
  onEdit: (task: Task) => void;
};

export function TaskList({ filter, onFilterChange, onAdd, onEdit }: Props) {
  const today = useToday();
  const tasks = useTasks(filter);
  const toggle = useToggleTask();
  const remove = useDeleteTask();
  const entering = useEntering(tasks.data !== undefined);

  // Each new change clears the message left by an earlier failed one.
  const toggleTask = (task: Task) => {
    remove.reset();
    toggle.mutate(task);
  };
  const deleteTask = (task: Task) => {
    toggle.reset();
    remove.mutate(task);
  };
  const confirmDelete = (task: Task) =>
    Alert.alert('Delete task?', task.title, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteTask(task) },
    ]);

  const current = FILTERS.find((f) => f.value === filter)!;

  return (
    <Screen title="Kaam">
      <View style={styles.filters}>
        {FILTERS.map(({ value, label }) => (
          <Chip
            key={value}
            testID={`filter-${value}`}
            label={label}
            selected={filter === value}
            onPress={() => onFilterChange(value)}
          />
        ))}
      </View>

      {(toggle.isError || remove.isError) && (
        <Banner>
          {failureText(
            toggle.error ?? remove.error,
            'Change save nahi hua.',
            'Change save nahi hua. Internet check karo.',
          )}
        </Banner>
      )}
      {tasks.isError && tasks.data && (
        <Banner tone={failureKind(tasks.error) === 'network' ? 'offline' : 'warning'}>
          Refresh nahi hua. Neeche kheench ke dobara try karo.
        </Banner>
      )}

      {tasks.data ? (
        <FlatList
          data={tasks.data}
          keyExtractor={(task) => task.id}
          refreshControl={
            <RefreshControl
              refreshing={tasks.isRefetching}
              onRefresh={() => void tasks.refetch()}
              colors={[color.yellow]}
              progressBackgroundColor={color.higher}
            />
          }
          ListEmptyComponent={<EmptyState mascot={current.mascot} title={current.empty} />}
          renderItem={({ item, index }) => (
            <Enter index={index} entering={entering}>
              <TaskRow
                task={item}
                today={today}
                onToggle={() => toggleTask(item)}
                onEdit={() => onEdit(item)}
                onDelete={() => confirmDelete(item)}
              />
            </Enter>
          )}
        />
      ) : (
        <View style={styles.fill}>
          {tasks.isError ? (
            <EmptyState
              mascot="sleepy"
              title="Tasks load nahi hue."
              action={
                <Button
                  testID="retry-tasks"
                  variant="ghost"
                  label="Phir try karo"
                  onPress={() => void tasks.refetch()}
                />
              }
            />
          ) : (
            <Skeleton testID="tasks-loading" />
          )}
        </View>
      )}

      <View style={styles.footer}>
        <Button testID="add-task" label="Add task" icon={PlusIcon} onPress={onAdd} />
      </View>
    </Screen>
  );
}

type RowProps = {
  task: Task;
  today: string;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

function TaskRow({ task, today, onToggle, onEdit, onDelete }: RowProps) {
  const done = task.done_at !== null;
  const due = task.due_at ? ` · ${formatDue(task.due_at, today)}` : '';

  return (
    <Row
      testID={`toggle-${task.id}`}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={task.title}
      onPress={onToggle}
      trailing={
        <View style={styles.actions}>
          <IconButton
            testID={`edit-${task.id}`}
            icon={PencilSimpleIcon}
            label={`Edit ${task.title}`}
            onPress={onEdit}
          />
          <IconButton
            testID={`delete-${task.id}`}
            icon={TrashIcon}
            label={`Delete ${task.title}`}
            onPress={onDelete}
          />
        </View>
      }>
      <View style={[styles.check, done && styles.checked]}>
        {done && <CheckIcon size={size.iconSmall} color={color.base} weight="bold" />}
      </View>
      <View style={styles.fill}>
        <AppText variant="strong" tone={done ? 'text2' : 'text'} style={done && styles.struck}>
          {task.title}
        </AppText>
        <AppText variant="caption" tone="text2">{`${PRIORITY_LABELS[task.priority]}${due}`}</AppText>
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
  },
  footer: { paddingHorizontal: space.xl, paddingVertical: space.md },
  check: {
    width: size.checkbox,
    height: size.checkbox,
    borderRadius: radius.pill,
    borderWidth: stroke.control,
    borderColor: color.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: { backgroundColor: color.blue },
  struck: { textDecorationLine: 'line-through' },
  actions: { flexDirection: 'row' },
});
