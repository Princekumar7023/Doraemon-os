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

  const close = () => setForm(null);
  const saved = (task: NewTask) => {
    // Never let a task that was just saved seem to disappear. A new one is not done yet; an
    // edited one stays as done or open as it was.
    const hiddenByDone = filter === 'done' && !form?.task;
    if (hiddenByDone || (filter === 'today' && !isDueToday(task, today))) setFilter('all');
    close();
  };

  if (form) {
    return (
      <TaskForm
        task={form.task}
        initialDay={filter === 'today' ? today : null}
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
