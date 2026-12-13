/**
 * One proposal from the Assistant: what it would save, with Edit, Cancel and Confirm. Nothing is
 * saved until Confirm, and Confirm saves once however often it is pressed.
 */
import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { AppText, type TextTone } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import {
  CheckCircleIcon,
  CheckIcon,
  DropIcon,
  ForkKnifeIcon,
  NoteIcon,
  WalletIcon,
  type Icon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { dueAtIST, dueParts, formatDay, formatDue, formatTime, PRIORITY_LABELS } from '@/features/tasks/logic';
import { MAX_AMOUNT, NOTE_MAX, parseAmount, type Kind } from '@/features/money/validators';
import { CATEGORIES } from '@/lib/categories';
import { formatINR } from '@/lib/dates';
import { useAmounts } from '@/lib/privacy';
import { failureText } from '@/lib/errors';
import { pickedDay, pickedTime, pickerValue } from '@/lib/picker';
import { color, motion, radius, size, space, stroke, tile } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import {
  applyAction,
  InvalidProposalError,
  MAX_WATER_ML,
  NOTE_BODY_MAX,
  TABLE_OF,
  TITLE_MAX,
  validateAction,
  type ConfirmedAction,
  type ProposedAction,
} from './actions';
import { MealBody, mealToSave, useMealEstimate } from './MealProposal';

export type Proposal = { id: string; action: ProposedAction };
/** 'saving' is a Confirm that has not been answered yet: the card is still open. */
export type ProposalStatus = 'open' | 'saving' | 'saved' | 'cancelled';

type Look = { icon: Icon; tone: TextTone; tile: string; label: string };

function lookOf(action: ProposedAction): Look {
  switch (action.type) {
    case 'create_task':
      return { icon: CheckCircleIcon, tone: 'blue', tile: tile.blue, label: 'Naya task' };
    case 'create_expense':
      return action.kind === 'expense'
        ? { icon: WalletIcon, tone: 'pink', tile: tile.pink, label: 'Kharcha' }
        : { icon: WalletIcon, tone: 'green', tile: tile.green, label: 'Aamdani' };
    case 'create_note':
      return { icon: NoteIcon, tone: 'yellow', tile: tile.yellow, label: 'Note' };
    case 'log_water':
      return { icon: DropIcon, tone: 'green', tile: tile.green, label: 'Paani' };
    case 'log_meal':
      return { icon: ForkKnifeIcon, tone: 'green', tile: tile.green, label: 'Khana' };
  }
}

// --- Editing: every field as typed, checked again by validateAction before Confirm. ----------

type Draft =
  | { type: 'create_task'; title: string; day: string | null; time: string | null; priority: 1 | 2 | 3 }
  | { type: 'create_expense'; kind: Kind; amount: string; category: string; note: string; date: string }
  | { type: 'create_note'; title: string; body: string }
  | { type: 'log_water'; ml: string }
  | { type: 'log_meal' };

function toDraft(action: ProposedAction): Draft {
  switch (action.type) {
    case 'create_task': {
      const { day, time } = dueParts(action.due_at ?? null);
      return { type: action.type, title: action.title, day, time, priority: action.priority };
    }
    case 'create_expense':
      return { ...action, amount: String(action.amount) };
    case 'create_note':
      return { ...action };
    case 'log_water':
      return { type: action.type, ml: String(action.ml) };
    case 'log_meal':
      return { type: action.type };
  }
}

/** The draft as a proposal, or null while it cannot be saved. */
function fromDraft(draft: Draft, today: string): ProposedAction | null {
  switch (draft.type) {
    case 'create_task':
      return validateAction(
        {
          type: draft.type,
          title: draft.title,
          due_at: draft.day ? dueAtIST(draft.day, draft.time) : undefined,
          priority: draft.priority,
        },
        today,
      );
    case 'create_expense': {
      const amount = parseAmount(draft.amount);
      return amount === null ? null : validateAction({ ...draft, amount }, today);
    }
    case 'create_note':
      return validateAction(draft, today);
    case 'log_water':
      return /^\s*\d+\s*$/.test(draft.ml) ? validateAction({ type: draft.type, ml: Number(draft.ml) }, today) : null;
    case 'log_meal':
      return null;
  }
}

const PROBLEM: Record<Exclude<Draft['type'], 'log_meal'>, string> = {
  create_task: 'Title likho.',
  create_expense: `Amount sahi likho: ₹0.01 se ${formatINR(MAX_AMOUNT)} tak.`,
  create_note: 'Title ya note likho.',
  log_water: `Paani 1 se ${MAX_WATER_ML} ml ke beech likho.`,
};

const signed = (kind: Kind, amount: number, format = formatINR) =>
  `${kind === 'expense' ? '-' : '+'}${format(amount)}`;

/** What a saved proposal leaves behind in the chat. */
function savedText(action: ConfirmedAction, format: (amount: number) => string): string {
  switch (action.type) {
    case 'create_task':
      return `Saved: task "${action.title}"`;
    case 'create_expense':
      return `Saved: ${signed(action.kind, action.amount, format)} ${action.category}`;
    case 'create_note':
      return `Saved: note "${action.title || action.body.slice(0, 40)}"`;
    case 'log_water':
      return `Saved: ${action.ml} ml paani`;
    case 'log_meal':
      return `Saved: ${action.description} (~${action.calories} kcal)`;
  }
}

// --- The card --------------------------------------------------------------------------------

type Props = {
  proposal: Proposal;
  today: string;
  /** True for the one Confirm that is the main thing to press on the screen. */
  glow: boolean;
  onStatus: (id: string, status: ProposalStatus) => void;
};

export function ActionPreview({ proposal, today, glow, onStatus }: Props) {
  const client = useQueryClient();
  const moving = useMotion();
  const { action } = proposal;
  const look = lookOf(action);
  const [draft, setDraft] = useState<Draft>(() => toDraft(action));
  const meal = useMealEstimate(action.type === 'log_meal' ? action.description : null);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<Exclude<ProposalStatus, 'saving'>>('open');
  const [saving, setSaving] = useState(false);
  // The action as it was saved; the words are made as they are shown, so amounts can be hidden.
  const [saved, setSaved] = useState<ConfirmedAction | null>(null);
  const money = useAmounts();
  const [error, setError] = useState<string | null>(null);
  // Set before React re-renders, so a second tap is ignored.
  const busy = useRef(false);

  const ready: ConfirmedAction | null =
    action.type === 'log_meal'
      ? mealToSave(meal)
      : (fromDraft(draft, today) as Exclude<ProposedAction, { type: 'log_meal' }> | null);

  const confirm = async () => {
    if (busy.current || status !== 'open' || !ready) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    onStatus(proposal.id, 'saving');
    try {
      await applyAction(ready, proposal.id);
      void client.invalidateQueries({ queryKey: [TABLE_OF[action.type]] });
      setSaved(ready);
      setStatus('saved');
      onStatus(proposal.id, 'saved');
    } catch (failure) {
      busy.current = false;
      onStatus(proposal.id, 'open');
      setError(
        failure instanceof InvalidProposalError
          ? failure.message
          : failureText(failure, 'Save nahi hua. Jo likha woh safe hai.', 'Save nahi hua: internet nahi mila. Jo likha woh safe hai; Confirm phir dabao.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    if (busy.current) return;
    setStatus('cancelled');
    onStatus(proposal.id, 'cancelled');
  };

  if (status === 'saved' && saved) {
    const text = savedText(saved, money.show);
    return <SavedMark text={text} label={money.spoken(text)} moving={moving} />;
  }

  const cancelled = status === 'cancelled';
  const waiting = action.type === 'log_meal' && meal.estimate.status === 'working';

  return (
    <View testID="proposal" style={[styles.card, cancelled && styles.cancelled]}>
      <View style={styles.head}>
        <View style={[styles.tile, { backgroundColor: look.tile }]}>
          <look.icon size={size.icon} color={color[look.tone]} weight="bold" />
        </View>
        <View style={styles.flex}>
          <AppText variant="strong">{look.label}</AppText>
          <AppText variant="caption" tone="text2">
            {cancelled ? 'AI ka sujhav' : 'AI ka sujhav · Confirm karne par hi save hoga'}
          </AppText>
        </View>
      </View>

      {action.type === 'log_meal' ? (
        <MealBody meal={meal} editing={editing && !cancelled} disabled={saving} />
      ) : editing && !cancelled ? (
        <EditFields draft={draft} onChange={setDraft} today={today} disabled={saving} />
      ) : (
        <Summary draft={draft} today={today} />
      )}

      {!cancelled && action.type !== 'log_meal' && !ready && (
        <AppText testID="proposal-problem" variant="label" tone="gold">
          {PROBLEM[action.type]}
        </AppText>
      )}

      {error && !cancelled && <Banner flush alert testID="proposal-error">{error}</Banner>}

      {cancelled ? (
        <AppText testID="proposal-cancelled" variant="label" tone="text2">
          Cancel kiya. Kuch save nahi hua.
        </AppText>
      ) : (
        <View style={styles.buttons}>
          <Button
            variant="ghost"
            testID="proposal-edit"
            label={editing ? 'Done' : 'Edit'}
            accessibilityLabel={editing ? 'Editing done' : `Edit ${look.label}`}
            disabled={saving}
            onPress={() => setEditing((on) => !on)}
          />
          <Button variant="ghost" testID="proposal-cancel" label="Cancel" disabled={saving} onPress={cancel} />
          <Button
            testID="proposal-confirm"
            label={saving ? 'Saving...' : 'Confirm'}
            accessibilityLabel={`Confirm ${look.label}`}
            disabled={!ready || waiting}
            busy={saving}
            glow={glow}
            onPress={() => void confirm()}
            style={styles.confirm}
          />
        </View>
      )}
    </View>
  );
}

/** A gold ring with a check springs in, then the card folds into one quiet line. */
export function SavedMark({ text, label, moving }: { text: string; label?: string; moving: boolean }) {
  const [folded, setFolded] = useState(!moving);
  const pop = useSharedValue(moving ? 0.6 : 1);

  useEffect(() => {
    if (!moving) return;
    pop.set(withSpring(1, motion.spring.fast));
    const timer = setTimeout(() => setFolded(true), motion.chat.savedHoldMs);
    return () => clearTimeout(timer);
  }, [moving, pop]);

  const ring = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));

  if (!folded) {
    return (
      <View testID="proposal-saved" style={styles.savedCheck} accessibilityLiveRegion="polite" accessibilityLabel={label ?? text}>
        <Animated.View style={[styles.ring, ring]}>
          <CheckIcon size={size.icon} color={color.gold} weight="bold" />
        </Animated.View>
      </View>
    );
  }
  return (
    <Animated.View
      testID="proposal-saved"
      entering={moving ? FadeIn.duration(motion.chat.riseMs) : undefined}
      style={styles.savedLine}
      accessibilityLiveRegion="polite">
      <CheckIcon size={size.iconSmall} color={color.green} weight="bold" />
      <AppText variant="label" tone="text2" style={styles.flex} accessibilityLabel={label}>
        {text}
      </AppText>
    </Animated.View>
  );
}

function Summary({ draft, today }: { draft: Draft; today: string }) {
  const money = useAmounts();
  switch (draft.type) {
    case 'create_task': {
      const due = draft.day ? formatDue(dueAtIST(draft.day, draft.time), today) : 'Koi date nahi';
      return (
        <View style={styles.fields}>
          <AppText variant="strong">{draft.title}</AppText>
          <AppText tone="text2">{`${draft.day ? `Due: ${due}` : due} · ${PRIORITY_LABELS[draft.priority]} priority`}</AppText>
        </View>
      );
    }
    case 'create_expense': {
      const shown = signed(draft.kind, parseAmount(draft.amount) ?? 0, money.show);
      return (
        <View style={styles.fields}>
          <AppText variant="amount" tone={draft.kind === 'expense' ? 'pink' : 'green'} accessibilityLabel={money.spoken(shown)}>
            {shown}
          </AppText>
          <AppText tone="text2">{[draft.category, draft.note, formatDay(draft.date)].filter(Boolean).join(' · ')}</AppText>
        </View>
      );
    }
    case 'create_note':
      return (
        <View style={styles.fields}>
          {draft.title ? <AppText variant="strong">{draft.title}</AppText> : null}
          {draft.body ? (
            <AppText tone="text2" numberOfLines={4}>
              {draft.body}
            </AppText>
          ) : null}
        </View>
      );
    case 'log_water':
      return (
        <AppText variant="amount" tone="green">
          {`${draft.ml} ml`}
        </AppText>
      );
    case 'log_meal':
      return null;
  }
}

type EditProps = { draft: Draft; onChange: (draft: Draft) => void; today: string; disabled: boolean };

function EditFields({ draft, onChange, today, disabled }: EditProps) {
  const [picking, setPicking] = useState<'date' | 'time' | null>(null);

  switch (draft.type) {
    case 'create_task': {
      const onPicked = (_event: unknown, date: Date) => {
        if (picking === 'date') onChange({ ...draft, day: pickedDay(date) });
        else onChange({ ...draft, day: draft.day ?? today, time: pickedTime(date) });
        setPicking(null);
      };
      return (
        <View style={styles.fields}>
          <Label>Title</Label>
          <Input testID="edit-title" accessibilityLabel="Title" value={draft.title} onChangeText={(title) => onChange({ ...draft, title })} editable={!disabled} maxLength={TITLE_MAX} />
          <Label>Due (IST)</Label>
          <View style={styles.line}>
            <Button variant="ghost" testID="edit-due-date" label={draft.day ? formatDay(draft.day) : 'Date chuno'} disabled={disabled} onPress={() => setPicking('date')} />
            <Button variant="ghost" testID="edit-due-time" label={draft.time ? formatTime(draft.time) : 'Time chuno'} disabled={disabled} onPress={() => setPicking('time')} />
            {draft.day && (
              <Button variant="ghost" testID="edit-due-clear" label="Hatao" accessibilityLabel="Due date hatao" disabled={disabled} onPress={() => onChange({ ...draft, day: null, time: null })} />
            )}
          </View>
          {picking && (
            <DateTimePicker
              mode={picking}
              presentation="dialog"
              value={pickerValue(draft.day ?? today, draft.time ?? '09:00')}
              onValueChange={onPicked}
              onDismiss={() => setPicking(null)}
            />
          )}
          <Label>Priority</Label>
          <View style={styles.line}>
            {([1, 2, 3] as const).map((value) => (
              <Chip accessibilityRole="radio" key={value} testID={`priority-${value}`} label={PRIORITY_LABELS[value]} selected={draft.priority === value} disabled={disabled} onPress={() => onChange({ ...draft, priority: value })} />
            ))}
          </View>
        </View>
      );
    }
    case 'create_expense': {
      const setKind = (kind: Kind) =>
        onChange({ ...draft, kind, category: (CATEGORIES[kind] as readonly string[]).includes(draft.category) ? draft.category : 'Other' });
      return (
        <View style={styles.fields}>
          <View style={styles.line}>
            <Chip accessibilityRole="radio" testID="kind-expense" label="Kharcha" selected={draft.kind === 'expense'} disabled={disabled} onPress={() => setKind('expense')} />
            <Chip accessibilityRole="radio" testID="kind-income" label="Aamdani" selected={draft.kind === 'income'} disabled={disabled} onPress={() => setKind('income')} />
          </View>
          <Label>Kitne rupaye (₹)</Label>
          <Input testID="edit-amount" accessibilityLabel="Rupaye" value={draft.amount} onChangeText={(amount) => onChange({ ...draft, amount })} editable={!disabled} keyboardType="decimal-pad" maxLength={14} />
          <Label>Category</Label>
          <View style={styles.line}>
            {CATEGORIES[draft.kind].map((name) => (
              <Chip accessibilityRole="radio" key={name} testID={`category-${name}`} label={name} selected={draft.category === name} disabled={disabled} onPress={() => onChange({ ...draft, category: name })} />
            ))}
          </View>
          <Label>Note</Label>
          <Input testID="edit-note" accessibilityLabel="Note" value={draft.note} onChangeText={(note) => onChange({ ...draft, note })} editable={!disabled} maxLength={NOTE_MAX} />
          <Label>Date (IST)</Label>
          <View style={styles.line}>
            <Button variant="ghost" testID="edit-date" label={formatDay(draft.date)} disabled={disabled} onPress={() => setPicking('date')} />
          </View>
          {picking && (
            <DateTimePicker
              mode="date"
              presentation="dialog"
              value={pickerValue(draft.date)}
              onValueChange={(_event: unknown, date: Date) => {
                const day = pickedDay(date);
                // Money cannot be logged for a day that has not come yet.
                onChange({ ...draft, date: day > today ? today : day });
                setPicking(null);
              }}
              onDismiss={() => setPicking(null)}
            />
          )}
        </View>
      );
    }
    case 'create_note':
      return (
        <View style={styles.fields}>
          <Label>Title</Label>
          <Input testID="edit-note-title" accessibilityLabel="Note title" value={draft.title} onChangeText={(title) => onChange({ ...draft, title })} editable={!disabled} maxLength={TITLE_MAX} />
          <Label>Note</Label>
          <Input testID="edit-note-body" accessibilityLabel="Note" value={draft.body} onChangeText={(body) => onChange({ ...draft, body })} editable={!disabled} multiline maxLength={NOTE_BODY_MAX} style={styles.multiline} />
        </View>
      );
    case 'log_water':
      return (
        <View style={styles.fields}>
          <Label>Paani (ml)</Label>
          <Input testID="edit-ml" accessibilityLabel="Paani ml" value={draft.ml} onChangeText={(ml) => onChange({ ...draft, ml })} editable={!disabled} keyboardType="number-pad" maxLength={4} />
        </View>
      );
    case 'log_meal':
      return null;
  }
}

function Label({ children }: { children: string }) {
  return (
    <AppText variant="label" tone="text2" style={styles.label}>
      {children}
    </AppText>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.goldBorder,
    backgroundColor: color.surface,
  },
  cancelled: { opacity: 0.5, borderColor: color.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tile: {
    width: size.iconTile,
    height: size.iconTile,
    borderRadius: space.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fields: { gap: space.xs },
  label: { marginTop: space.sm },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  multiline: { maxHeight: size.multilineMax },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  confirm: { flexGrow: 1 },
  savedCheck: { alignItems: 'center', paddingVertical: space.sm },
  ring: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.pill,
    borderWidth: stroke.mark,
    borderColor: color.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: size.touch },
});
