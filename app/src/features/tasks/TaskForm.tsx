import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { failureText } from '@/lib/errors';
import { pickedDay, pickedTime, pickerValue } from '@/lib/picker';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import { dueAtIST, dueParts, formatDay, formatTime, PRIORITY_LABELS, type Task } from './logic';
import { useCreateTask, useUpdateTask, type NewTask } from './queries';

const DEFAULT_TIME = '09:00';

type Props = {
  /** The saved task being changed; leave out for a new one. */
  task?: Task;
  /** The date a new task starts with. */
  initialDay?: string | null;
  onSaved: (task: NewTask) => void;
  onClose: () => void;
};

export function TaskForm({ task, initialDay = null, onSaved, onClose }: Props) {
  const today = useToday();
  const create = useCreateTask();
  const update = useUpdateTask();
  const write = task ? update : create;
  const [saved] = useState(() => dueParts(task?.due_at ?? null));
  const [title, setTitle] = useState(task?.title ?? '');
  const [day, setDay] = useState(task ? saved.day : initialDay);
  const [time, setTime] = useState(saved.time);
  const [priority, setPriority] = useState<Task['priority']>(task?.priority ?? 2);
  const [picking, setPicking] = useState<'date' | 'time' | null>(null);
  // Set before React re-renders, so a second tap on Save is ignored.
  const saving = useRef(false);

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

  const canSave = title.trim() !== '' && !write.isPending;

  const save = () => {
    if (!canSave || saving.current) return;
    // An untouched due date is kept to the second, not rebuilt from what is on screen.
    const sameDue = task !== undefined && day === saved.day && time === saved.time;
    const due_at = sameDue ? task.due_at : day ? dueAtIST(day, time) : null;
    const values = { title: title.trim(), priority, due_at };
    if (task && sameDue && values.title === task.title && priority === task.priority) {
      return onClose();
    }
    saving.current = true;
    const options = {
      onSuccess: () => onSaved(values),
      onError: () => {
        saving.current = false;
      },
    };
    if (task) update.mutate({ id: task.id, ...values }, options);
    else create.mutate(values, options);
  };

  const onPicked = (_event: unknown, date: Date) => {
    if (picking === 'date') {
      setDay(pickedDay(date));
    } else {
      setDay((current) => current ?? today);
      setTime(pickedTime(date));
    }
    setPicking(null);
  };

  return (
    <Screen title={task ? 'Kaam badlo' : 'Naya kaam'}>
      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <AppText variant="label" tone="text2">
          Title
        </AppText>
        <Input
          testID="task-title"
          accessibilityLabel="Title"
          autoFocus={!task}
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

        {write.isError && (
          <View style={styles.banner}>
            <Banner>
              {failureText(
                write.error,
                'Save nahi hua.',
                'Save nahi hua. Internet check karke phir try karo.',
              )}
            </Banner>
          </View>
        )}

        <Button
          testID="save-task"
          label={write.isPending ? 'Saving…' : 'Save'}
          disabled={!canSave}
          busy={write.isPending}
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
