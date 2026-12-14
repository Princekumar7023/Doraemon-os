import { uuid } from 'expo';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner, Toast } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { TrashIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { Row } from '@/components/ui/Row';
import { Skeleton } from '@/components/ui/Skeleton';
import { TintedCard } from '@/components/ui/TintedCard';
import { formatDay } from '@/features/tasks/logic';
import { failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import { useAddWorkout, useRemoveWorkout, useWorkouts } from './body-queries';
import { Page } from './parts';
import { lastDays, minutesOn } from './stats';
import { useUndo } from './useUndo';

export const KINDS = ['walk', 'run', 'gym', 'yoga', 'cycle', 'other'] as const;
export const KIND_LABEL: Record<string, string> = {
  walk: 'Walk',
  run: 'Run',
  gym: 'Gym',
  yoga: 'Yoga',
  cycle: 'Cycle',
  other: 'Other',
};

const whole = (text: string, min: number, max: number) => {
  const plain = text.trim();
  if (!/^\d+$/.test(plain)) return null;
  const value = Number(plain);
  return value >= min && value <= max ? value : null;
};

export function WorkoutScreen() {
  const today = useToday();
  const week = lastDays(today, 7);
  const workouts = useWorkouts(week[0]);
  const add = useAddWorkout();
  const remove = useRemoveWorkout();
  const [kind, setKind] = useState<(typeof KINDS)[number]>('walk');
  const [minutesText, setMinutes] = useState('');
  const [kcalText, setKcal] = useState('');
  // Kept until it has been saved, so that trying again cannot log it twice.
  const [id, setId] = useState(() => uuid.v4());
  const [deleted, setDeleted] = useUndo();
  const saving = useRef(false);

  const minutes = whole(minutesText, 1, 1440);
  const kcal = kcalText.trim() === '' ? null : whole(kcalText, 0, 10000);
  const badKcal = kcalText.trim() !== '' && kcal === null;
  const rows = workouts.data;

  const submit = () => {
    if (saving.current || minutes === null || badKcal) return;
    saving.current = true;
    add.mutate(
      { id, kind, minutes, kcal_burned: kcal },
      {
        onSuccess: () => {
          setMinutes('');
          setKcal('');
          setId(uuid.v4());
        },
        onSettled: () => {
          saving.current = false;
        },
      },
    );
  };

  return (
    <Page>
      <View style={styles.inset}>
        <View style={styles.chips}>
          {KINDS.map((one) => (
            <Chip
              key={one}
              testID={`workout-kind-${one}`}
              accessibilityRole="radio"
              label={KIND_LABEL[one]}
              selected={kind === one}
              onPress={() => setKind(one)}
            />
          ))}
        </View>
        <Input
          testID="workout-minutes"
          accessibilityLabel="Minutes"
          variant="amount"
          value={minutesText}
          onChangeText={setMinutes}
          editable={!add.isPending}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="Kitne minute?"
        />
        <Input
          testID="workout-kcal"
          accessibilityLabel="Calories burned, optional"
          value={kcalText}
          onChangeText={setKcal}
          editable={!add.isPending}
          keyboardType="number-pad"
          maxLength={5}
          placeholder="Kcal jale (optional)"
        />
        {minutesText !== '' && minutes === null && <Banner flush>Minute 1 se 1440 ke beech likho.</Banner>}
        {badKcal && <Banner flush>Kcal 0 se 10000 ke beech likho, ya khali chhodo.</Banner>}
        {add.isError && (
          <Banner testID="workout-error" flush>
            {failureText(add.error, 'Workout save nahi hua.', 'Workout save nahi hua. Internet check karke dobara dabao.')}
          </Banner>
        )}
        <Button
          testID="workout-save"
          label={add.isPending ? 'Saving…' : 'Workout likho'}
          disabled={minutes === null || badKcal || add.isPending}
          busy={add.isPending}
          onPress={submit}
        />
      </View>

      {rows && (
        <TintedCard tone="warning" testID="workout-totals" containerStyle={styles.card}>
          <AppText variant="amount">{`Aaj ${minutesOn(rows, [today])} min`}</AppText>
          <AppText variant="label">{`Pichhle 7 din: ${minutesOn(rows, week)} min`}</AppText>
        </TintedCard>
      )}

      {deleted && (
        <View style={styles.inset}>
          <Toast
            action={{
              testID: 'workout-undo',
              label: 'Undo',
              onPress: () => {
                remove.mutate({ id: deleted, deleted: false });
                setDeleted(null);
              },
            }}>
            Workout delete ho gaya
          </Toast>
        </View>
      )}
      {remove.isError && <Banner>Delete nahi hua. Internet check karo.</Banner>}

      {!rows ? (
        workouts.isError ? (
          <EmptyState
            mascot="sleepy"
            title="Entries load nahi hui."
            action={<Button testID="health-retry" variant="ghost" label="Phir try karo" onPress={() => void workouts.refetch()} />}
          />
        ) : (
          <Skeleton testID="health-loading" />
        )
      ) : rows.length === 0 ? (
        <EmptyState mascot="happy" title="Is hafte koi workout nahi likha." />
      ) : (
        <View>
          {rows.map((row) => {
            const name = `${KIND_LABEL[row.kind] ?? row.kind} · ${row.minutes} min`;
            return (
              <Row
                key={row.id}
                testID={`workout-row-${row.id}`}
                trailing={
                  <IconButton
                    testID={`workout-delete-${row.id}`}
                    icon={TrashIcon}
                    label={`Delete ${name}`}
                    onPress={() =>
                      remove.mutate({ id: row.id, deleted: true }, { onSuccess: () => setDeleted(row.id) })
                    }
                  />
                }>
                <View style={styles.fill}>
                  <AppText variant="strong">{name}</AppText>
                  <AppText variant="caption" tone="text2">
                    {`${formatDay(row.logged_on)}${row.kcal_burned === null ? '' : ` · ${row.kcal_burned} kcal`}`}
                  </AppText>
                </View>
              </Row>
            );
          })}
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  inset: { paddingHorizontal: space.xl, gap: space.sm },
  card: { marginHorizontal: space.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
