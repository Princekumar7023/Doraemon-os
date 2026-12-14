import { uuid } from 'expo';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner, Toast } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { TrashIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { Row } from '@/components/ui/Row';
import { Skeleton } from '@/components/ui/Skeleton';
import { TintedCard } from '@/components/ui/TintedCard';
import { formatDay } from '@/features/tasks/logic';
import { useAuth } from '@/lib/auth';
import { failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import { useLogWeight, useRemoveWeight, useWeights } from './body-queries';
import { Page } from './parts';
import { Sparkline } from './Sparkline';
import { lastDays, weightTrend } from './stats';
import { useUndo } from './useUndo';
import { parseMeasure, WEIGHT_KG } from './validators';

const NOTE_MAX = 500;
const signed = (value: number) => `${value > 0 ? '+' : ''}${value}`;

export function WeightScreen() {
  const today = useToday();
  const userId = useAuth().session?.user.id;
  const weights = useWeights();
  const add = useLogWeight();
  const remove = useRemoveWeight();
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  // Kept until it has been saved, so that trying again cannot log it twice.
  const [id, setId] = useState(() => uuid.v4());
  const [deleted, setDeleted] = useUndo();
  const saving = useRef(false);

  const kg = parseMeasure(text, WEIGHT_KG);
  const rows = weights.data;

  const submit = () => {
    if (saving.current || kg === null || !userId) return;
    saving.current = true;
    add.mutate(
      { userId, id, kg, note: note.trim() },
      {
        onSuccess: () => {
          setText('');
          setNote('');
          setId(uuid.v4());
        },
        onSettled: () => {
          saving.current = false;
        },
      },
    );
  };

  const trend = weightTrend(rows ?? [], today);
  const change =
    trend.change === null
      ? null
      : trend.change === 0
        ? 'Pehle log ke barabar.'
        : `Pehle log se ${signed(trend.change)} kg.`;

  return (
    <Page>
      <View style={styles.inset}>
        <AppText variant="label" tone="text2">
          Aaj ka wazan (kg)
        </AppText>
        <Input
          testID="weight-kg"
          accessibilityLabel="Weight in kg"
          variant="amount"
          value={text}
          onChangeText={setText}
          editable={!add.isPending}
          keyboardType="decimal-pad"
          maxLength={5}
          placeholder="kg"
        />
        <Input
          testID="weight-note"
          accessibilityLabel="Note, optional"
          value={note}
          onChangeText={setNote}
          editable={!add.isPending}
          maxLength={NOTE_MAX}
          placeholder="Note (optional)"
        />
        {text !== '' && kg === null && (
          <Banner flush>{`Wazan ${WEIGHT_KG.min} se ${WEIGHT_KG.max} kg likho, ek decimal tak.`}</Banner>
        )}
        {add.isError && (
          <Banner testID="weight-error" flush>
            {failureText(add.error, 'Wazan save nahi hua.', 'Wazan save nahi hua. Internet check karke dobara dabao.')}
          </Banner>
        )}
        <Button
          testID="weight-save"
          label={add.isPending ? 'Saving…' : 'Wazan likho'}
          disabled={kg === null || !userId || add.isPending}
          busy={add.isPending}
          onPress={submit}
        />
      </View>

      {trend.latest && (
        <TintedCard tone="habits" testID="weight-trend" containerStyle={styles.card}>
          <AppText variant="amount">{`${trend.latest.kg} kg`}</AppText>
          {change && <AppText variant="label">{change}</AppText>}
          {trend.points.length > 0 && (
            <Sparkline
              points={trend.points}
              from={lastDays(today, 30)[0]}
              today={today}
              label={`Pichhle 30 din ka wazan, abhi ${trend.latest.kg} kg`}
            />
          )}
          <AppText variant="caption" tone="text2">
            Pichhle 30 din
          </AppText>
        </TintedCard>
      )}

      {deleted && (
        <View style={styles.inset}>
          <Toast
            action={{
              testID: 'weight-undo',
              label: 'Undo',
              onPress: () => {
                if (!userId) return;
                remove.mutate({ userId, id: deleted, deleted: false });
                setDeleted(null);
              },
            }}>
            Wazan delete ho gaya
          </Toast>
        </View>
      )}
      {remove.isError && <Banner>Delete nahi hua. Internet check karo.</Banner>}

      {!rows ? (
        weights.isError ? (
          <EmptyState
            mascot="sleepy"
            title="Entries load nahi hui."
            action={<Button testID="health-retry" variant="ghost" label="Phir try karo" onPress={() => void weights.refetch()} />}
          />
        ) : (
          <Skeleton testID="health-loading" />
        )
      ) : rows.length === 0 ? (
        <EmptyState mascot="happy" title="Abhi koi wazan nahi likha." />
      ) : (
        <View>
          {rows.map((row) => (
            <Row
              key={row.id}
              testID={`weight-row-${row.id}`}
              trailing={
                <IconButton
                  testID={`weight-delete-${row.id}`}
                  icon={TrashIcon}
                  label={`Delete ${row.kg} kg, ${formatDay(row.logged_on)}`}
                  onPress={() => {
                    if (!userId) return;
                    remove.mutate(
                      { userId, id: row.id, deleted: true },
                      { onSuccess: () => setDeleted(row.id) },
                    );
                  }}
                />
              }>
              <View style={styles.fill}>
                <AppText variant="strong">{`${row.kg} kg`}</AppText>
                <AppText variant="caption" tone="text2">
                  {formatDay(row.logged_on)}
                </AppText>
              </View>
            </Row>
          ))}
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  inset: { paddingHorizontal: space.xl, gap: space.sm },
  card: { marginHorizontal: space.xl },
});
