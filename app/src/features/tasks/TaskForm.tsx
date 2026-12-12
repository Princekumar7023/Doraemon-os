import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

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
    <Screen title="Naya kaam">
      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <AppText variant="label" tone="text2">
          Title
        </AppText>
        <Input
          testID="task-title"
          accessibilityLabel="Title"
          autoFocus
          value={title}
          onChangeText={setTitle}
          maxLength={500}
          placeholder="Kya karna hai?"
          returnKeyType="done"
          onSubmitEditing={save}
        />

        <AppText variant="label" tone="text2" style={styles.label}>
          Due (IST)
        </AppText>
        <View style={styles.line}>
          <Button
            testID="due-date"
            variant="ghost"
            label={day ? formatDay(day) : 'Set date'}
            onPress={() => setPicking('date')}
          />
          <Button
            testID="due-time"
            variant="ghost"
            label={time ? formatTime(time) : 'Set time'}
            onPress={() => setPicking('time')}
          />
          {day && (
            <Button
              testID="due-clear"
              variant="ghost"
              label="Clear"
              onPress={() => {
                setDay(null);
                setTime(null);
              }}
            />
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

        <AppText variant="label" tone="text2" style={styles.label}>
          Priority
        </AppText>
        <View style={[styles.line, styles.priorities]}>
          {([1, 2, 3] as const).map((value) => (
            <Chip
              key={value}
              testID={`priority-${value}`}
              label={PRIORITY_LABELS[value]}
              selected={priority === value}
              onPress={() => setPriority(value)}
            />
          ))}
        </View>

        {create.isError && (
          <View style={styles.banner}>
            <Banner>
              {failureText(
                create.error,
                'Save nahi hua.',
                'Save nahi hua. Internet check karke phir try karo.',
              )}
            </Banner>
          </View>
        )}

        <Button
          testID="save-task"
          label={create.isPending ? 'Saving…' : 'Save'}
          disabled={!canSave}
          busy={create.isPending}
          onPress={save}
        />
        <Button testID="cancel-task" variant="ghost" label="Cancel" onPress={onClose} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { padding: space.xl, gap: space.sm },
  label: { marginTop: space.md },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  priorities: { marginBottom: space.xl },
  banner: { marginHorizontal: -space.xl },
});
