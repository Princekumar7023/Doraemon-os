import { useState } from 'react';

import { isDueToday, type TaskFilter } from '@/features/tasks/logic';
import type { NewTask } from '@/features/tasks/queries';
import { TaskForm } from '@/features/tasks/TaskForm';
import { TaskList } from '@/features/tasks/TaskList';
import { useToday } from '@/lib/useToday';

export default function TasksScreen() {
  const today = useToday();
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [adding, setAdding] = useState(false);

  const close = () => setAdding(false);
  const saved = (task: NewTask) => {
    // Never let a task that was just added seem to disappear.
    if (filter === 'done' || (filter === 'today' && !isDueToday(task, today))) setFilter('all');
    close();
  };

  if (adding) {
    return (
      <TaskForm initialDay={filter === 'today' ? today : null} onSaved={saved} onClose={close} />
    );
  }
  return <TaskList filter={filter} onFilterChange={setFilter} onAdd={() => setAdding(true)} />;
}
