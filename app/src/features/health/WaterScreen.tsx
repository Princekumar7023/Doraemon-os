import { uuid } from 'expo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner, Toast } from '@/components/ui/Banner';
import { BigNumber } from '@/components/ui/BigNumber';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { Input } from '@/components/ui/Input';
import { DropIcon } from '@/components/ui/icons';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/lib/auth';
import { failureKind, failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, motion, space } from '@/theme/theme';

import { CustomWater } from './CustomWater';
import { EditEntry, type Entry } from './EditEntry';
import { DEFAULT_GOALS, DOUBLE_TAP_MS, parseGoal, percent, sumToday, WATER_SIZES } from './logic';
import { confirmDelete, DeleteFailed, EntryRow, Page } from './parts';
import { useAddWater, useDeleteWater, useGoals, useSaveGoals, useWaterLogs } from './queries';

export function WaterScreen() {
  const today = useToday();
  const water = useWaterLogs(today);
  const goals = useGoals();
  const addWater = useAddWater();
  const removeWater = useDeleteWater();
  // Shown only when the total cannot show that a glass was saved.
  const [savedMl, setSavedMl] = useState<number | null>(null);
  const [custom, setCustom] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const closeEdit = useCallback(() => setEditing(null), []);
  // Refs are set before React re-renders, so a second tap is ignored.
  const lastTap = useRef({ button: '', at: 0 });
  const adding = useRef(false);
  const undoing = useRef(false);

  useEffect(() => {
    if (savedMl === null) return;
    const timer = setTimeout(() => setSavedMl(null), motion.toastMs);
    return () => clearTimeout(timer);
  }, [savedMl]);

  /** False for the second tap of a double tap. */
  const firstTap = (button: string) => {
    const at = Date.now();
    if (lastTap.current.button === button && at - lastTap.current.at < DOUBLE_TAP_MS) return false;
    lastTap.current = { button, at };
    return true;
  };

  const waterRows = water.data;
  const entering = useEntering(waterRows !== undefined);

  // The id of the glass whose save last failed, unless a reload shows that it did arrive.
  const failedWater =
    addWater.isError && !waterRows?.some((row) => row.id === addWater.variables.id)
      ? addWater.variables
      : null;

  const drink = (ml: number) => {
    if (adding.current || !firstTap(`water-${ml}`)) return;
    adding.current = true;
    const unseen = waterRows === undefined;
    setSavedMl(null);
    // Retrying a failed glass reuses its id, so it cannot be counted twice.
    addWater.mutate(
      { id: failedWater?.ml === ml ? failedWater.id : uuid.v4(), ml },
      {
        onSuccess: () => {
          if (unseen) setSavedMl(ml);
        },
        onSettled: () => {
          adding.current = false;
        },
      },
    );
  };

  const last = waterRows?.[0];
  const undo = () => {
    if (!last || undoing.current || !firstTap('undo')) return;
    undoing.current = true;
    removeWater.mutate(last, {
      onSettled: () => {
        undoing.current = false;
      },
    });
  };

  const goal = goals.data?.water_goal_ml ?? (goals.isError ? DEFAULT_GOALS.water_goal_ml : undefined);
  const drunk = waterRows && sumToday(waterRows, (row) => row.ml, today);
  const known = drunk !== undefined && goal !== undefined;
  const share = known ? percent(drunk, goal) : 0;
  const entries: Entry[] = (waterRows ?? []).map((row) => ({ ...row, type: 'water' as const }));

  const refetch = () => {
    void water.refetch();
    void goals.refetch();
  };

  return (
    <Page
      over={editing && <EditEntry key={editing.id} entry={editing} onClose={closeEdit} />}
      refreshControl={
        <RefreshControl
          refreshing={water.isRefetching}
          onRefresh={refetch}
          colors={[color.gold]}
          progressBackgroundColor={color.raised}
        />
      }>
      <View testID="water-summary" style={styles.inset}>
        <AppText variant="label" tone="text2">
          Aaj ka paani
        </AppText>
        <BigNumber
          value={drunk}
          format={(value) => `${Number.isFinite(value) ? Math.round(value) : '—'} ml`}
          tone="green"
        />
        {goal !== undefined && (
          <AppText variant="caption" tone="text2">
            {known ? `${goal} ml ka ${share}%` : `Goal ${goal} ml`}
          </AppText>
        )}
        <ProgressBar testID="water-progress" label="Paani" percent={share} tone="sky" />
        {known && drunk >= goal && <AppText variant="label">Goal poora ho gaya.</AppText>}
      </View>

      <View>
        <View style={styles.buttons}>
          {WATER_SIZES.map((ml) => (
            <Button
              key={ml}
              testID={`water-${ml}`}
              variant="ghost"
              icon={DropIcon}
              label={`+${ml} ml`}
              accessibilityLabel={`Add ${ml} ml water`}
              disabled={addWater.isPending}
              onPress={() => drink(ml)}
              style={styles.quick}
            />
          ))}
          <Button
            testID="water-custom"
            variant="ghost"
            label="Custom"
            accessibilityLabel="Add a custom amount of water"
            disabled={custom}
            onPress={() => setCustom(true)}
            style={styles.quick}
          />
        </View>
        {custom && <CustomWater onClose={() => setCustom(false)} />}
        {last && (
          <View style={styles.undo}>
            <Button
              testID="water-undo"
              variant="ghost"
              label={`Undo ${last.ml} ml`}
              disabled={removeWater.isPending}
              onPress={undo}
            />
          </View>
        )}
        {failedWater && (
          <Banner testID="water-error">
            {failureText(
              addWater.error,
              'Paani save nahi hua.',
              'Paani save nahi hua. Internet check karke dobara dabao.',
            )}
          </Banner>
        )}
        {savedMl !== null && (
          <View style={styles.toast}>
            <Toast>{`${savedMl} ml save ho gaya`}</Toast>
          </View>
        )}
      </View>

      {goals.isError && !goals.data && (
        <Banner tone="warning">Goal load nahi hua, abhi default goal dikh raha hai.</Banner>
      )}
      {goals.data && <GoalEditor goal={goals.data.water_goal_ml} calories={goals.data.calorie_goal} />}
      {removeWater.isError && <DeleteFailed error={removeWater.error} />}
      {water.isError && entries.length > 0 && (
        <Banner tone={failureKind(water.error) === 'network' ? 'offline' : 'warning'}>
          Refresh nahi hua. Neeche kheench ke dobara try karo.
        </Banner>
      )}

      {entries.length > 0 ? (
        <View>
          <AppText variant="label" tone="text2" style={styles.inset}>
            Aaj ka log
          </AppText>
          {entries.map((entry, index) => (
            <Enter key={entry.id} index={index} entering={entering}>
              <EntryRow
                entry={entry}
                onEdit={() => setEditing(entry)}
                onDelete={() => confirmDelete(entry, () => entry.type === 'water' && removeWater.mutate(entry))}
              />
            </Enter>
          ))}
        </View>
      ) : waterRows ? (
        <EmptyState mascot="happy" title="Aaj paani log nahi hua." />
      ) : water.isError ? (
        <EmptyState
          mascot="sleepy"
          title="Entries load nahi hui."
          action={<Button testID="health-retry" variant="ghost" label="Phir try karo" onPress={refetch} />}
        />
      ) : (
        <Skeleton testID="health-loading" />
      )}
    </Page>
  );
}

/** The daily water goal, changed in place. */
function GoalEditor({ goal, calories }: { goal: number; calories: number }) {
  const userId = useAuth().session?.user.id;
  const save = useSaveGoals();
  // Null while the box is closed.
  const [text, setText] = useState<string | null>(null);
  const ml = text === null ? null : parseGoal(text);

  if (text === null) {
    return (
      <View style={styles.undo}>
        <Button
          testID="water-goal-edit"
          variant="ghost"
          label={`Goal badlo (${goal} ml)`}
          onPress={() => setText(String(goal))}
        />
      </View>
    );
  }

  return (
    <View style={[styles.inset, styles.editor]}>
      <Input
        testID="water-goal-ml"
        accessibilityLabel="Water goal in ml"
        value={text}
        onChangeText={setText}
        editable={!save.isPending}
        keyboardType="number-pad"
        maxLength={6}
        autoFocus
      />
      {save.isError && (
        <AppText variant="label">
          {failureText(save.error, 'Goal save nahi hua.', 'Goal save nahi hua. Internet check karo.')}
        </AppText>
      )}
      <View style={styles.row}>
        <Button
          testID="water-goal-save"
          variant="ghost"
          label={save.isPending ? 'Saving…' : 'Save'}
          disabled={ml === null || !userId || save.isPending}
          busy={save.isPending}
          onPress={() => {
            if (ml === null || !userId) return;
            save.mutate(
              { userId, goals: { water_goal_ml: ml, calorie_goal: calories } },
              { onSuccess: () => setText(null) },
            );
          }}
        />
        <Button testID="water-goal-cancel" variant="ghost" label="Cancel" disabled={save.isPending} onPress={() => setText(null)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Keeps its own width, so on a narrow phone a whole button moves down instead of its label breaking.
  quick: { flexGrow: 1 },
  inset: { paddingHorizontal: space.xl, gap: space.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.xl },
  undo: { alignItems: 'flex-start', paddingHorizontal: space.xl, paddingTop: space.sm },
  toast: { paddingHorizontal: space.xl, paddingTop: space.sm },
  editor: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
});
