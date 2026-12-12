import { uuid } from 'expo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Banner, Toast } from '@/components/ui/Banner';
import { BigNumber } from '@/components/ui/BigNumber';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { IconButton } from '@/components/ui/IconButton';
import { DropIcon, TrashIcon } from '@/components/ui/icons';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Row } from '@/components/ui/Row';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { failureKind, failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, motion, space } from '@/theme/theme';

import { CustomWater } from './CustomWater';
import { EditEntry, type Entry } from './EditEntry';
import {
  DEFAULT_GOALS,
  DOUBLE_TAP_MS,
  istTime,
  newestFirst,
  percent,
  sumToday,
  WATER_SIZES,
} from './logic';
import { MealEntry } from './MealEntry';
import {
  useAddWater,
  useDeleteMeal,
  useDeleteWater,
  useGoals,
  useMealLogs,
  useWaterLogs,
} from './queries';

export function HealthScreen() {
  const today = useToday();
  const insets = useSafeAreaInsets();
  const water = useWaterLogs(today);
  const meals = useMealLogs(today);
  const goals = useGoals();
  const addWater = useAddWater();
  const removeWater = useDeleteWater();
  const removeMeal = useDeleteMeal();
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
  const mealRows = meals.data;
  const loaded = waterRows !== undefined && mealRows !== undefined;
  const failed = water.isError || meals.isError;
  const entering = useEntering(loaded);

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

  const confirmDelete = (entry: Entry) =>
    Alert.alert(
      'Delete entry?',
      entry.type === 'water' ? `${entry.ml} ml paani` : entry.description.slice(0, 100),
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            entry.type === 'water' ? removeWater.mutate(entry) : removeMeal.mutate(entry),
        },
      ],
    );

  const entries = newestFirst<Entry>([
    ...(waterRows ?? []).map((row) => ({ ...row, type: 'water' as const })),
    ...(mealRows ?? []).map((row) => ({ ...row, type: 'meal' as const })),
  ]);

  const goal = goals.data ?? (goals.isError ? DEFAULT_GOALS : undefined);
  const drunk = waterRows && sumToday(waterRows, (row) => row.ml, today);
  const eaten = mealRows && sumToday(mealRows, (row) => row.calories, today);

  const refetch = () => {
    void water.refetch();
    void meals.refetch();
    void goals.refetch();
  };

  // Scrolls with the list, so large font sizes and the keyboard never squeeze the entries out.
  const header = (
    <View>
      <Summary
        testID="water"
        label="Paani"
        unit="ml"
        total={drunk}
        goal={goal?.water_goal_ml}
        reached={(total, target) => (total >= target ? 'Goal poora ho gaya.' : null)}
      />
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

      <Summary
        testID="meal"
        label="Calories"
        unit="kcal"
        total={eaten}
        goal={goal?.calorie_goal}
        reached={(total, target) =>
          total > target ? `Goal se ${total - target} kcal zyada.` : null
        }
        note={mealRows?.some((row) => row.estimated) ? 'Isme AI ka andaaza shamil hai.' : undefined}
      />
      <MealEntry />

      {goals.isError && !goals.data && (
        <Banner tone="warning">Goal load nahi hua, abhi default goal dikh raha hai.</Banner>
      )}
      {(removeWater.isError || removeMeal.isError) && (
        <Banner>
          {failureText(
            removeWater.error ?? removeMeal.error,
            'Delete nahi hua.',
            'Delete nahi hua. Internet check karo.',
          )}
        </Banner>
      )}
      {failed && entries.length > 0 && (
        <Banner tone={failureKind(water.error ?? meals.error) === 'network' ? 'offline' : 'warning'}>
          Refresh nahi hua. Neeche kheench ke dobara try karo.
        </Banner>
      )}
      {entries.length > 0 && (
        <AppText variant="label" tone="text2" style={styles.heading}>
          Aaj ka log
        </AppText>
      )}
    </View>
  );

  return (
    <Screen topInset={false}>
      {/* Hidden while an entry is edited, not removed: what was typed here stays. */}
      <KeyboardAvoidingView behavior="padding" style={[styles.fill, editing && styles.hidden]}>
        <FlatList
          data={entries}
          keyExtractor={(entry) => entry.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: space.xl + insets.bottom }}
          refreshControl={
            <RefreshControl
              refreshing={water.isRefetching || meals.isRefetching}
              onRefresh={refetch}
              colors={[color.yellow]}
              progressBackgroundColor={color.higher}
            />
          }
          ListHeaderComponent={header}
          ListEmptyComponent={
            loaded ? (
              <EmptyState mascot="happy" title="Aaj kuch log nahi hua." />
            ) : failed ? (
              <EmptyState
                mascot="sleepy"
                title="Entries load nahi hui."
                action={
                  <Button testID="health-retry" variant="ghost" label="Phir try karo" onPress={refetch} />
                }
              />
            ) : (
              <Skeleton testID="health-loading" />
            )
          }
          renderItem={({ item, index }) => (
            <Enter index={index} entering={entering}>
              <EntryRow
                entry={item}
                onEdit={() => setEditing(item)}
                onDelete={() => confirmDelete(item)}
              />
            </Enter>
          )}
        />
      </KeyboardAvoidingView>
      {editing && <EditEntry key={editing.id} entry={editing} onClose={closeEdit} />}
    </Screen>
  );
}

type SummaryProps = {
  /** `water` gives the test ids water-summary and water-progress. */
  testID: string;
  label: string;
  unit: string;
  /** Undefined until the entries have loaded. */
  total: number | undefined;
  goal: number | undefined;
  /** A word about having reached or passed the goal, if there is one to say. */
  reached: (total: number, goal: number) => string | null;
  note?: string;
};

/** Today's figure against its goal, in the health accent. */
function Summary({ testID, label, unit, total, goal, reached, note }: SummaryProps) {
  const known = total !== undefined && goal !== undefined;
  const share = known ? percent(total, goal) : 0;
  const word = known ? reached(total, goal) : null;

  return (
    <View testID={`${testID}-summary`} style={styles.summary}>
      <AppText variant="label" tone="text2">
        {label}
      </AppText>
      <BigNumber
        value={total}
        format={(value) => `${Number.isFinite(value) ? Math.round(value) : '—'} ${unit}`}
        tone="green"
      />
      {goal !== undefined && (
        <AppText variant="caption" tone="text2">
          {known ? `${goal} ${unit} ka ${share}%` : `Goal ${goal} ${unit}`}
        </AppText>
      )}
      <ProgressBar testID={`${testID}-progress`} label={label} percent={share} tone="green" />
      {word && <AppText variant="label">{word}</AppText>}
      {note && (
        <AppText variant="caption" tone="text2">
          {note}
        </AppText>
      )}
    </View>
  );
}

type EntryRowProps = { entry: Entry; onEdit: () => void; onDelete: () => void };

function EntryRow({ entry, onEdit, onDelete }: EntryRowProps) {
  const water = entry.type === 'water';
  const name = water ? `${entry.ml} ml paani` : entry.description;
  const time = istTime(entry.logged_at);

  return (
    <Row
      testID={`edit-${entry.id}`}
      onPress={onEdit}
      trailing={
        <IconButton
          testID={`delete-${entry.id}`}
          icon={TrashIcon}
          label={`Delete ${name.slice(0, 100)}`}
          onPress={onDelete}
        />
      }>
      <View testID={`entry-${entry.id}`} style={styles.fill}>
        <AppText variant="strong" numberOfLines={2}>
          {name}
        </AppText>
        <AppText variant="caption" tone="text2">
          {!water && entry.estimated ? `Estimate · ${time}` : time}
        </AppText>
      </View>
      {!water && (
        <AppText variant="amount" tone="green">
          {`${entry.calories} kcal`}
        </AppText>
      )}
    </Row>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
  // Keeps its own width, so on a narrow phone a whole button moves down instead of its label breaking.
  quick: { flexGrow: 1 },
  summary: { paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.sm, gap: space.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.xl },
  undo: { alignItems: 'flex-start', paddingHorizontal: space.xl, paddingTop: space.sm },
  toast: { paddingHorizontal: space.xl, paddingTop: space.sm },
  heading: { paddingHorizontal: space.xl, paddingTop: space.xl },
});
