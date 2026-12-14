/**
 * Keeps the phone's reminders in step with the saved tasks and settings. It watches the cached task
 * list rather than each button, so every way a task changes is covered: the Tasks screen, the
 * Assistant's Confirm, a change that failed and was put back.
 *
 * It draws nothing. While the tasks or the settings are not loaded it leaves the reminders alone,
 * so opening the app offline does not remove them.
 */
import { router } from 'expo-router';
import { useEffect } from 'react';

import { useBills } from '@/features/bills/queries';
import { useHabitLogs, useHabits } from '@/features/habits/queries';
import { useNotes } from '@/features/notes/queries';
import { useTasks } from '@/features/tasks/queries';
import { useAuth } from '@/lib/auth';
import { useToday } from '@/lib/useToday';

import { askPermissionOnce, useWake } from './permissions';
import { useReminderPrefs } from './prefs';
import {
  applyDailyReminders,
  cancelAllReminders,
  inBackground,
  onBriefingTap,
  showWhileOpen,
  syncBillReminders,
  syncHabitReminders,
  syncNoteReminders,
  syncTaskReminders,
} from './schedule';

export function ReminderSync() {
  const { status } = useAuth();

  useEffect(() => {
    if (status === 'signedOut') inBackground(cancelAllReminders);
  }, [status]);

  return status === 'signedIn' ? <Following /> : null;
}

function Following() {
  const { data: tasks } = useTasks('all');
  const { data: notes } = useNotes();
  const { data: habits } = useHabits();
  const { data: habitLogs } = useHabitLogs();
  const today = useToday();
  const { data: bills } = useBills();
  const { data: prefs } = useReminderPrefs();
  // Runs both passes again when permission may have changed.
  const wake = useWake();

  useEffect(showWhileOpen, []);
  // The briefing is Home's first card.
  useEffect(() => onBriefingTap(() => router.navigate('/')), []);

  const wantsAny = Boolean(
    prefs &&
      (prefs.task_reminders || prefs.briefing_reminder || prefs.water_reminders || prefs.budget_alerts),
  );
  useEffect(() => {
    if (wantsAny) void askPermissionOnce();
  }, [wantsAny]);

  useEffect(() => {
    if (prefs) inBackground(() => applyDailyReminders(prefs));
  }, [prefs, wake]);

  useEffect(() => {
    if (prefs && tasks) inBackground(() => syncTaskReminders(tasks, prefs.task_reminders));
  }, [tasks, prefs, wake]);

  // Notes' reminders follow the same switch as the tasks'.
  useEffect(() => {
    if (prefs && notes) inBackground(() => syncNoteReminders(notes, prefs.task_reminders));
  }, [notes, prefs, wake]);

  // And so do the bills'.
  useEffect(() => {
    if (prefs && bills) inBackground(() => syncBillReminders(bills, prefs.task_reminders));
  }, [bills, prefs, wake]);

  // A habit's daily reminder is its own switch: the time on the habit. One already ticked today
  // does not ring today.
  useEffect(() => {
    if (!habits || !habitLogs) return;
    const done = new Set(habitLogs.filter((log) => log.day === today).map((log) => log.habit_id));
    inBackground(() => syncHabitReminders(habits, done));
  }, [habits, habitLogs, today, wake]);

  return null;
}
