import { useEffect, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { ActionSheet } from '@/components/ui/ActionSheet';
import { AppText } from '@/components/ui/AppText';
import { Banner, Toast } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { IconButton } from '@/components/ui/IconButton';
import {
  CheckIcon,
  DotsThreeVerticalIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import type { Mood } from '@/components/ui/Mascot';
import { Row } from '@/components/ui/Row';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { useDeletedCount } from '@/features/trash/queries';
import { TrashScreen } from '@/features/trash/TrashScreen';
import { failureKind, failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { REPEAT_LABELS } from '@/lib/repeat';
import { color, radius, semantic, size, space, stroke } from '@/theme/theme';

import { formatDue, matchesTask, PRIORITY_LABELS, type Task, type TaskFilter } from './logic';
import { tickPatch, useDeleteTask, usePutBackTask, useTasks, useToggleTask } from './queries';

const FILTERS: { value: TaskFilter; label: string; empty: string; mascot: Mood }[] = [
  { value: 'today', label: 'Today', empty: 'Aaj ka koi kaam baaki nahi.', mascot: 'happy' },
  { value: 'all', label: 'All', empty: 'Abhi koi task nahi hai.', mascot: 'sleepy' },
  { value: 'done', label: 'Done', empty: 'Abhi kuch done nahi hua.', mascot: 'thinking' },
];

/** How long "undo" stays after a repeating task is ticked. */
const UNDO_MS = 6000;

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
  const putBack = usePutBackTask();
  const remove = useDeleteTask();
  const entering = useEntering(tasks.data !== undefined);
  const [search, setSearch] = useState('');
  const [menu, setMenu] = useState(false);
  const [trash, setTrash] = useState(false);
  // The repeating task just ticked, as it was, and the date it moved to.
  const [moved, setMoved] = useState<{ task: Task; next: string } | null>(null);
  const shown = tasks.data?.filter((task) => matchesTask(task, search));

  useEffect(() => {
    if (!moved) return;
    const timer = setTimeout(() => setMoved(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [moved]);

  // Each new change clears the message left by an earlier failed one.
  const toggleTask = (task: Task) => {
    // A second tap while "undo" shows would skip a date.
    if (moved?.task.id === task.id) return;
    remove.reset();
    putBack.reset();
    const patch = tickPatch(task, today);
    toggle.mutate(task);
    if ('due_at' in patch) setMoved({ task, next: patch.due_at });
  };
  const undo = () => {
    // The task as it was before the tick carries the date to go back to.
    if (moved) putBack.mutate(moved.task);
    setMoved(null);
  };
  const deleteTask = (task: Task) => {
    toggle.reset();
    remove.mutate(task);
  };
  const confirmDelete = (task: Task) =>
    Alert.alert('Delete task?', `${task.title}\n30 din tak Recently Deleted mein rahega.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteTask(task) },
    ]);

  const current = FILTERS.find((f) => f.value === filter)!;

  return (
    <Screen
      title="Kaam"
      action={
        <IconButton
          testID="tasks-menu"
          icon={DotsThreeVerticalIcon}
          label="More options"
          onPress={() => setMenu(true)}
        />
      }>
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

      <View style={styles.search}>
        <Input
          testID="task-search"
          accessibilityLabel="Search tasks"
          value={search}
          onChangeText={setSearch}
          placeholder="Search"
        />
      </View>

      {(toggle.isError || remove.isError || putBack.isError) && (
        <Banner>
          {failureText(
            toggle.error ?? remove.error ?? putBack.error,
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
          data={shown}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(task) => task.id}
          refreshControl={
            <RefreshControl
              refreshing={tasks.isRefetching}
              onRefresh={() => void tasks.refetch()}
              colors={[color.gold]}
              progressBackgroundColor={color.raised}
            />
          }
          ListEmptyComponent={
            search.trim() ? (
              <EmptyState mascot="thinking" title="Koi kaam match nahi hua." />
            ) : (
              <EmptyState mascot={current.mascot} title={current.empty} />
            )
          }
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

      {moved && (
        <View style={styles.moved}>
          <View style={styles.fill}>
            <Toast>{`Ho gaya. Agli baar: ${formatDue(moved.next, today)}`}</Toast>
          </View>
          <Button testID="undo-repeat" variant="ghost" label="Wapas lo" onPress={undo} />
        </View>
      )}

      {menu && <TaskMenu onTrash={() => setTrash(true)} onClose={() => setMenu(false)} />}
      {trash && <TrashScreen onClose={() => setTrash(false)} />}

      <View style={styles.footer}>
        <Button testID="add-task" label="Add task" icon={PlusIcon} onPress={onAdd} />
      </View>
    </Screen>
  );
}

/** The "⋮" of the Tasks screen. Recently Deleted is counted only while it is open. */
function TaskMenu({ onTrash, onClose }: { onTrash: () => void; onClose: () => void }) {
  const deleted = useDeletedCount();
  return (
    <ActionSheet
      testID="tasks-menu-sheet"
      onClose={onClose}
      sections={[
        {
          actions: [
            { key: 'open-trash', label: 'Recently Deleted', icon: TrashIcon, count: deleted, onPress: onTrash },
          ],
        },
      ]}
    />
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
  const repeat = task.repeat_rule && task.repeat_rule !== 'none' ? ` · ${REPEAT_LABELS[task.repeat_rule]}` : '';
  const due = task.due_at ? ` · ${formatDue(task.due_at, today)}${repeat}` : '';

  return (
    <Row
      tone="tasks"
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
  search: { paddingHorizontal: space.xl, paddingBottom: space.sm },
  moved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
  },
  footer: { paddingHorizontal: space.xl, paddingVertical: space.md },
  check: {
    width: size.checkbox,
    height: size.checkbox,
    borderRadius: radius.pill,
    borderWidth: stroke.mark,
    borderColor: semantic.tasks,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: { backgroundColor: semantic.tasks },
  struck: { textDecorationLine: 'line-through' },
  actions: { flexDirection: 'row' },
});
