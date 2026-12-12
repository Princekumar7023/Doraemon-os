import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';

import { useToday } from '@/lib/useToday';

import { formatDue, PRIORITY_LABELS, type Task, type TaskFilter } from './logic';
import { useDeleteTask, useTasks, useToggleTask } from './queries';

const FILTERS: { value: TaskFilter; label: string; empty: string }[] = [
  { value: 'today', label: 'Today', empty: 'Nothing due today.' },
  { value: 'all', label: 'All', empty: 'No tasks yet.' },
  { value: 'done', label: 'Done', empty: 'Nothing done yet.' },
];

type Props = {
  filter: TaskFilter;
  onFilterChange: (filter: TaskFilter) => void;
  onAdd: () => void;
};

export function TaskList({ filter, onFilterChange, onAdd }: Props) {
  const today = useToday();
  const tasks = useTasks(filter);
  const toggle = useToggleTask();
  const remove = useDeleteTask();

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

  return (
    <View className="flex-1 bg-white">
      <View className="flex-row gap-2 px-4 py-3">
        {FILTERS.map(({ value, label }) => (
          <Pressable
            key={value}
            testID={`filter-${value}`}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === value }}
            onPress={() => onFilterChange(value)}
            className={`rounded-full border px-4 py-2 ${
              filter === value ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
            }`}>
            <Text className={filter === value ? 'font-semibold text-white' : 'text-slate-700'}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      {(toggle.isError || remove.isError) && (
        <Text className="bg-red-50 px-4 py-2 text-red-700">
          Could not save that change. Check your internet.
        </Text>
      )}
      {tasks.isError && tasks.data && (
        <Text className="bg-amber-50 px-4 py-2 text-amber-800">
          Could not refresh. Pull down to try again.
        </Text>
      )}

      {tasks.data ? (
        <FlatList
          data={tasks.data}
          keyExtractor={(task) => task.id}
          refreshControl={
            <RefreshControl refreshing={tasks.isRefetching} onRefresh={() => void tasks.refetch()} />
          }
          ListEmptyComponent={
            <Text className="px-4 py-10 text-center text-slate-500">
              {FILTERS.find((f) => f.value === filter)?.empty}
            </Text>
          }
          renderItem={({ item }) => (
            <TaskRow
              task={item}
              today={today}
              onToggle={() => toggleTask(item)}
              onDelete={() => confirmDelete(item)}
            />
          )}
        />
      ) : (
        <View className="flex-1 items-center justify-center px-6">
          {tasks.isError ? (
            <>
              <Text className="mb-4 text-slate-600">Could not load your tasks.</Text>
              <Pressable
                testID="retry-tasks"
                accessibilityRole="button"
                onPress={() => void tasks.refetch()}
                className="rounded-lg border border-blue-600 px-5 py-2">
                <Text className="font-semibold text-blue-600">Try again</Text>
              </Pressable>
            </>
          ) : (
            <ActivityIndicator testID="tasks-loading" size="large" />
          )}
        </View>
      )}

      <Pressable
        testID="add-task"
        accessibilityRole="button"
        onPress={onAdd}
        className="m-4 items-center rounded-lg bg-blue-600 py-3">
        <Text className="text-base font-semibold text-white">Add task</Text>
      </Pressable>
    </View>
  );
}

type RowProps = {
  task: Task;
  today: string;
  onToggle: () => void;
  onDelete: () => void;
};

function TaskRow({ task, today, onToggle, onDelete }: RowProps) {
  const done = task.done_at !== null;
  const due = task.due_at ? ` · ${formatDue(task.due_at, today)}` : '';

  return (
    <View className="flex-row items-center border-b border-slate-100 px-4">
      <Pressable
        testID={`toggle-${task.id}`}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={task.title}
        onPress={onToggle}
        className="flex-1 flex-row items-center py-3">
        <View
          className={`mr-3 h-6 w-6 items-center justify-center rounded-full border-2 ${
            done ? 'border-blue-600 bg-blue-600' : 'border-slate-400'
          }`}>
          {done && <Text className="text-xs font-bold text-white">✓</Text>}
        </View>
        <View className="flex-1">
          <Text className={`text-base ${done ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
            {task.title}
          </Text>
          <Text className="text-sm text-slate-500">{`${PRIORITY_LABELS[task.priority]}${due}`}</Text>
        </View>
      </Pressable>
      <Pressable
        testID={`delete-${task.id}`}
        accessibilityRole="button"
        accessibilityLabel={`Delete ${task.title}`}
        onPress={onDelete}
        className="py-3 pl-3">
        <Text className="text-sm text-red-600">Delete</Text>
      </Pressable>
    </View>
  );
}
