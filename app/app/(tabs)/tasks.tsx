import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { isDueToday, type Task, type TaskFilter } from '@/features/tasks/logic';
import type { NewTask } from '@/features/tasks/queries';
import { TaskForm } from '@/features/tasks/TaskForm';
import { TaskList } from '@/features/tasks/TaskList';
import { useToday } from '@/lib/useToday';

export default function TasksScreen() {
  const today = useToday();
  const [filter, setFilter] = useState<TaskFilter>('all');
  // null while the list is shown; `task` is absent for a new one.
  const [form, setForm] = useState<{ task?: Task } | null>(null);
  const router = useRouter();
  // "?new=1" (with a day) opens a blank form, as Home's "+" and "Add Task" do.
  const asked = useLocalSearchParams<{ new?: string; day?: string }>();
  const day = typeof asked.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(asked.day) ? asked.day : null;
  const shown = form ?? (asked.new === '1' ? {} : null);

  const close = () => {
    setForm(null);
    router.setParams({ new: undefined, day: undefined });
  };
  const saved = (task: NewTask) => {
    // Never let a task that was just saved seem to disappear. A new one is not done yet; an
    // edited one stays as done or open as it was.
    const hiddenByDone = filter === 'done' && !shown?.task;
    if (hiddenByDone || (filter === 'today' && !isDueToday(task, today))) setFilter('all');
    close();
  };

  if (shown) {
    return (
      <TaskForm
        task={shown.task}
        initialDay={day ?? (filter === 'today' ? today : null)}
        onSaved={saved}
        onClose={close}
      />
    );
  }
  return (
    <TaskList
      filter={filter}
      onFilterChange={setFilter}
      onAdd={() => setForm({})}
      onEdit={(task) => setForm({ task })}
    />
  );
}
