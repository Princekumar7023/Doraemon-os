import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { useToday } from '@/lib/useToday';

import { dueAtIST, formatDay, formatTime, PRIORITY_LABELS, type Task } from './logic';
import { useCreateTask, type NewTask } from './queries';

const DEFAULT_TIME = '09:00';
const two = (n: number) => String(n).padStart(2, '0');

// The native picker speaks the phone's local time. Only the digits are passed to it and read
// back, and they are always meant as IST, so the phone's time zone never shifts a due date.
function pickerValue(day: string, time: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, month - 1, date, hours, minutes);
}

type Props = {
  initialDay: string | null;
  onSaved: (task: NewTask) => void;
  onClose: () => void;
};

export function TaskForm({ initialDay, onSaved, onClose }: Props) {
  const today = useToday();
  const create = useCreateTask();
  const [title, setTitle] = useState('');
  const [day, setDay] = useState(initialDay);
  const [time, setTime] = useState<string | null>(null);
  const [priority, setPriority] = useState<Task['priority']>(2);
  const [picking, setPicking] = useState<'date' | 'time' | null>(null);

  // The Android back button closes the form instead of leaving the tab.
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        onClose();
        return true;
      });
      return () => listener.remove();
    }, [onClose]),
  );

  const canSave = title.trim() !== '' && !create.isPending;

  const save = () => {
    if (!canSave) return;
    const task = { title, priority, due_at: day ? dueAtIST(day, time) : null };
    create.mutate(task, { onSuccess: () => onSaved(task) });
  };

  const onPicked = (_event: unknown, date: Date) => {
    if (picking === 'date') {
      setDay(`${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`);
    } else {
      setDay((current) => current ?? today);
      setTime(`${two(date.getHours())}:${two(date.getMinutes())}`);
    }
    setPicking(null);
  };

  return (
    <ScrollView className="flex-1 bg-white" contentContainerClassName="p-4" keyboardShouldPersistTaps="handled">
      <Text className="mb-1 text-sm text-slate-500">Title</Text>
      <TextInput
        testID="task-title"
        accessibilityLabel="Title"
        autoFocus
        value={title}
        onChangeText={setTitle}
        maxLength={500}
        placeholder="What needs doing?"
        placeholderTextColor="#94a3b8"
        returnKeyType="done"
        onSubmitEditing={save}
        className="mb-4 rounded-lg border border-slate-300 px-3 py-3 text-base text-slate-900"
      />

      <Text className="mb-1 text-sm text-slate-500">Due (IST)</Text>
      <View className="mb-4 flex-row items-center gap-2">
        <Pressable
          testID="due-date"
          accessibilityRole="button"
          onPress={() => setPicking('date')}
          className="rounded-lg border border-slate-300 px-4 py-3">
          <Text className="text-slate-900">{day ? formatDay(day) : 'Set date'}</Text>
        </Pressable>
        <Pressable
          testID="due-time"
          accessibilityRole="button"
          onPress={() => setPicking('time')}
          className="rounded-lg border border-slate-300 px-4 py-3">
          <Text className="text-slate-900">{time ? formatTime(time) : 'Set time'}</Text>
        </Pressable>
        {day && (
          <Pressable
            testID="due-clear"
            accessibilityRole="button"
            onPress={() => {
              setDay(null);
              setTime(null);
            }}
            className="px-2 py-3">
            <Text className="text-blue-600">Clear</Text>
          </Pressable>
        )}
      </View>

      {picking && (
        <DateTimePicker
          mode={picking}
          presentation="dialog"
          value={pickerValue(day ?? today, time ?? DEFAULT_TIME)}
          onValueChange={onPicked}
          onDismiss={() => setPicking(null)}
        />
      )}

      <Text className="mb-1 text-sm text-slate-500">Priority</Text>
      <View className="mb-6 flex-row gap-2">
        {([1, 2, 3] as const).map((value) => (
          <Pressable
            key={value}
            testID={`priority-${value}`}
            accessibilityRole="button"
            accessibilityState={{ selected: priority === value }}
            onPress={() => setPriority(value)}
            className={`flex-1 items-center rounded-lg border py-3 ${
              priority === value ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
            }`}>
            <Text className={priority === value ? 'font-semibold text-white' : 'text-slate-700'}>
              {PRIORITY_LABELS[value]}
            </Text>
          </Pressable>
        ))}
      </View>

      {create.isError && (
        <Text className="mb-3 text-red-700">Could not save. Check your internet and try again.</Text>
      )}

      <Pressable
        testID="save-task"
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSave }}
        disabled={!canSave}
        onPress={save}
        className={`mb-3 items-center rounded-lg bg-blue-600 py-3 ${canSave ? '' : 'opacity-50'}`}>
        <Text className="text-base font-semibold text-white">
          {create.isPending ? 'Saving…' : 'Save'}
        </Text>
      </Pressable>
      <Pressable
        testID="cancel-task"
        accessibilityRole="button"
        onPress={onClose}
        className="items-center py-3">
        <Text className="text-base text-slate-600">Cancel</Text>
      </Pressable>
    </ScrollView>
  );
}
