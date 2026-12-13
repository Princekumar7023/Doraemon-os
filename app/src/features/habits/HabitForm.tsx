/** A new habit, or changing one: its name, icon and optional daily reminder. */
import DateTimePicker from '@expo/ui/community/datetime-picker';
import { uuid } from 'expo';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Press } from '@/components/ui/Press';
import { closeUnlessDirty, NoteSheet } from '@/features/notes/NoteSheet';
import { ensureNotificationPermission } from '@/features/notifications/permissions';
import { formatTime } from '@/features/tasks/logic';
import { failureText } from '@/lib/errors';
import { pickedTime, pickerValue } from '@/lib/picker';
import { useToday } from '@/lib/useToday';
import { color, radius, size, space, stroke } from '@/theme/theme';

import { HABIT_ICONS } from './icons';
import { NAME_MAX, type Habit } from './logic';
import { useSaveHabit } from './queries';

const DEFAULT_TIME = '08:00';

type Props = {
  /** Leave out for a new one. */
  habit?: Habit;
  onClose: () => void;
};

export function HabitForm({ habit, onClose }: Props) {
  const today = useToday();
  const save = useSaveHabit();
  const [id] = useState(() => habit?.id ?? uuid.v4());
  const [name, setName] = useState(habit?.name ?? '');
  const [icon, setIcon] = useState(habit?.icon ?? HABIT_ICONS[0].key);
  const [time, setTime] = useState(habit?.remind_time ?? null);
  const [picking, setPicking] = useState(false);
  const saving = useRef(false);

  const dirty =
    name !== (habit?.name ?? '') ||
    icon !== (habit?.icon ?? HABIT_ICONS[0].key) ||
    time !== (habit?.remind_time ?? null);
  const canSave = name.trim() !== '' && !save.isPending;

  const submit = () => {
    if (!canSave || saving.current) return;
    if (!dirty) return onClose();
    saving.current = true;
    if (time) void ensureNotificationPermission();
    save.mutate(
      { id, name, icon, remind_time: time },
      {
        onSuccess: onClose,
        onError: () => {
          saving.current = false;
        },
      },
    );
  };

  return (
    <NoteSheet
      testIDs={{ sheet: 'habit-form', save: 'habit-save', cancel: 'habit-cancel' }}
      title={habit ? 'Habit badlo' : 'Nayi habit'}
      canSave={canSave}
      saving={save.isPending}
      onSave={submit}
      onCancel={() => closeUnlessDirty(dirty, onClose)}>
      {save.isError && (
        <Banner testID="habit-error">
          {failureText(save.error, 'Save nahi hua.', 'Save nahi hua. Internet check karke phir try karo.')}
        </Banner>
      )}
      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <Input
          testID="habit-name"
          accessibilityLabel="Habit ka naam"
          value={name}
          onChangeText={setName}
          maxLength={NAME_MAX}
          placeholder="Kaunsi aadat? Jaise: 10 page padhna"
        />
        <AppText variant="label" tone="text2" style={styles.label}>
          Icon
        </AppText>
        <View style={styles.icons}>
          {HABIT_ICONS.map(({ key, label, icon: IconShape }) => {
            const picked = icon === key;
            return (
              <Press
                key={key}
                testID={`icon-${key}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: picked }}
                accessibilityLabel={label}
                onPress={() => setIcon(key)}
                style={[styles.icon, picked && styles.picked]}>
                <IconShape size={size.icon} color={picked ? color.base : color.text} />
              </Press>
            );
          })}
        </View>

        <AppText variant="label" tone="text2" style={styles.label}>
          Roz ka reminder (optional)
        </AppText>
        <View style={styles.line}>
          <Button
            testID="habit-time"
            variant="ghost"
            label={time ? formatTime(time) : 'Set time'}
            onPress={() => setPicking(true)}
          />
          {time && (
            <Button testID="habit-time-clear" variant="ghost" label="Hatao" onPress={() => setTime(null)} />
          )}
        </View>
        {picking && (
          <DateTimePicker
            mode="time"
            presentation="dialog"
            value={pickerValue(today, time ?? DEFAULT_TIME)}
            onValueChange={(_event: unknown, date: Date) => {
              setPicking(false);
              setTime(pickedTime(date));
            }}
            onDismiss={() => setPicking(false)}
          />
        )}
      </ScrollView>
    </NoteSheet>
  );
}

const styles = StyleSheet.create({
  form: { padding: space.xl, gap: space.sm },
  label: { marginTop: space.md },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  icon: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.input,
    borderWidth: stroke.control,
    borderColor: color.edge,
    backgroundColor: color.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  picked: { backgroundColor: color.text, borderColor: color.text },
});
