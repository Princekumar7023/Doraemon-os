import DateTimePicker from '@expo/ui/community/datetime-picker';
import { uuid } from 'expo';
import { useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';

import { ReminderOptions } from '@/components/ReminderOptions';
import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { BellIcon, LockSimpleIcon, LockSimpleOpenIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { ensureNotificationPermission } from '@/features/notifications/permissions';
import { dueAtIST, dueParts, formatDay, formatTime } from '@/features/tasks/logic';
import { failureText } from '@/lib/errors';
import { pickedDay, pickedTime, pickerValue } from '@/lib/picker';
import type { Repeat, RemindStyle } from '@/lib/repeat';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import { FolderPicker } from './FolderPicker';
import { isUnlocking, unlock, UNLOCK_PROBLEM, type Unlock } from './lock';
import {
  cleanDraft,
  DEFAULT_FOLDER,
  FOLDER_MAX,
  noteProblem,
  TITLE_MAX,
  tooLongMessage,
  type Note,
} from './logic';
import { closeUnlessDirty, NoteSheet } from './NoteSheet';
import { useCreateFolder, useSaveNote } from './queries';

const DEFAULT_TIME = '09:00';

type Props = {
  note: Note;
  folders: string[];
  onClose: () => void;
};

export function NoteEditor({ note, folders, onClose }: Props) {
  const today = useToday();
  const save = useSaveNote();
  const makeFolder = useCreateFolder();
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [folder, setFolder] = useState(note.folder);
  const [locked, setLocked] = useState(note.locked ?? false);
  // As picked; an untouched reminder is saved exactly as it was.
  const [saved] = useState(() => {
    const parts = dueParts(note.remind_at ?? null);
    return { day: parts.day, time: parts.day ? (parts.time ?? '00:00') : null };
  });
  const [day, setDay] = useState(saved.day);
  const [time, setTime] = useState(saved.time);
  const [repeat, setRepeat] = useState<Repeat>(note.remind_repeat ?? 'none');
  const [style, setStyle] = useState<RemindStyle>(note.remind_style ?? 'alarm');
  const [reminding, setReminding] = useState(false);
  const [picking, setPicking] = useState<'date' | 'time' | null>(null);
  const [lockProblem, setLockProblem] = useState<Exclude<Unlock, 'ok'> | null>(null);
  // Hides a locked note's text after the app has been left, until it is unlocked again.
  const [covered, setCovered] = useState(false);
  // Set before React re-renders, so a second tap on Save is ignored.
  const saving = useRef(false);

  const secret = locked || (note.locked ?? false);
  useEffect(() => {
    if (!secret) return;
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'background' && !isUnlocking()) setCovered(true);
    });
    return () => app.remove();
  }, [secret]);

  const draft = { title, body, folder };
  const problem = noteProblem(draft);
  const sameTime = day === saved.day && time === saved.time;
  const remindAt = sameTime ? (note.remind_at ?? null) : day ? dueAtIST(day, time) : null;
  const reminderChanged =
    !sameTime ||
    repeat !== (note.remind_repeat ?? 'none') ||
    style !== (note.remind_style ?? 'alarm');
  const lockChanged = locked !== (note.locked ?? false);
  const dirty =
    title !== note.title ||
    body !== note.body ||
    folder !== note.folder ||
    lockChanged ||
    reminderChanged;
  const canSave = problem === null && !save.isPending && !covered;
  const passed = remindAt !== null && repeat === 'none' && Date.parse(remindAt) <= Date.parse(`${today}T00:00:00+05:30`);

  const submit = () => {
    if (!canSave || saving.current) return;
    if (!dirty) return onClose();
    saving.current = true;
    const clean = cleanDraft(draft, folders);
    // A folder named here is kept even if the note later leaves it.
    if (clean.folder !== DEFAULT_FOLDER && !folders.includes(clean.folder)) {
      makeFolder.mutate({ id: uuid.v4(), name: clean.folder });
    }
    // Only what changed beyond the words is sent, so the rest stays as the database has it.
    const extras = {
      ...(lockChanged && { locked }),
      ...(reminderChanged && {
        remind_at: remindAt,
        remind_repeat: remindAt ? repeat : ('none' as const),
        remind_style: style,
      }),
    };
    if (reminderChanged && remindAt) void ensureNotificationPermission();
    save.mutate(
      { id: note.id, ...clean, ...extras },
      {
        onSuccess: onClose,
        onError: () => {
          saving.current = false;
        },
      },
    );
  };

  // Both ways are checked: nobody locks a note they could not open again.
  const toggleLock = async () => {
    setLockProblem(null);
    const result = await unlock(locked ? 'Note ka lock hatao' : 'Note lock karo');
    if (result === 'ok') setLocked(!locked);
    else setLockProblem(result);
  };

  const uncover = async () => {
    setLockProblem(null);
    const result = await unlock('Locked note kholo');
    if (result === 'ok') setCovered(false);
    else setLockProblem(result);
  };

  const onPicked = (_event: unknown, date: Date) => {
    if (picking === 'date') {
      setDay(pickedDay(date));
      setTime((current) => current ?? DEFAULT_TIME);
    } else {
      setDay((current) => current ?? today);
      setTime(pickedTime(date));
    }
    setPicking(null);
  };

  return (
    <NoteSheet
      testIDs={{ sheet: 'note-editor', save: 'save-note', cancel: 'cancel-note' }}
      title="Edit note"
      canSave={canSave}
      saving={save.isPending}
      onSave={submit}
      onCancel={() => closeUnlessDirty(dirty, onClose)}>
      {covered ? (
        <View testID="note-covered">
          <EmptyState
            title="Locked note"
            message={lockProblem ? UNLOCK_PROBLEM[lockProblem] : undefined}
            action={
              <Button testID="note-uncover" variant="ghost" label="Kholo" onPress={() => void uncover()} />
            }
          />
        </View>
      ) : (
        <>
          {save.isError && (
            <Banner testID="note-error">
              {failureText(
                save.error,
                'Save nahi hua. Aapka text yahin safe hai.',
                'Save nahi hua. Aapka text yahin safe hai; internet check karke Save dabao.',
              )}
            </Banner>
          )}
          {problem === 'too-long' && <Banner>{tooLongMessage(body.length)}</Banner>}
          {problem === 'empty' && (
            <Banner tone="warning">Note mein title ya kuch text chahiye.</Banner>
          )}
          {lockProblem && <Banner tone="warning">{UNLOCK_PROBLEM[lockProblem]}</Banner>}

          <View style={styles.fields}>
            <Input
              testID="note-title"
              accessibilityLabel="Title"
              variant="heading"
              value={title}
              onChangeText={setTitle}
              editable={!save.isPending}
              maxLength={TITLE_MAX}
              placeholder="Title"
            />
            <View style={styles.tools}>
              <Button
                testID="note-reminder"
                variant="ghost"
                icon={BellIcon}
                label={day ? `${formatDay(day)}, ${formatTime(time ?? DEFAULT_TIME)}` : 'Reminder'}
                onPress={() => setReminding((open) => !open)}
              />
              <Button
                testID="note-lock"
                variant="ghost"
                icon={locked ? LockSimpleIcon : LockSimpleOpenIcon}
                label={locked ? 'Locked' : 'Lock'}
                accessibilityLabel={locked ? 'Locked. Lock hatao' : 'Note lock karo'}
                onPress={() => void toggleLock()}
              />
            </View>
          </View>

          {reminding ? (
            <ScrollView
              style={styles.panel}
              contentContainerStyle={styles.fields}
              keyboardShouldPersistTaps="handled">
              <View style={styles.tools}>
                <Button
                  testID="remind-date"
                  variant="ghost"
                  label={day ? formatDay(day) : 'Set date'}
                  onPress={() => setPicking('date')}
                />
                <Button
                  testID="remind-time"
                  variant="ghost"
                  label={time ? formatTime(time) : 'Set time'}
                  onPress={() => setPicking('time')}
                />
                {day && (
                  <Button
                    testID="remind-clear"
                    variant="ghost"
                    label="Reminder hatao"
                    onPress={() => {
                      setDay(null);
                      setTime(null);
                      setRepeat('none');
                    }}
                  />
                )}
              </View>
              {passed && (
                <AppText variant="caption">Yeh din beet chuka hai, reminder nahi aayega.</AppText>
              )}
              {day && (
                <ReminderOptions
                  repeat={repeat}
                  style={style}
                  onRepeat={setRepeat}
                  onStyle={setStyle}
                  disabled={save.isPending}
                />
              )}
              {picking && (
                <DateTimePicker
                  mode={picking}
                  presentation="dialog"
                  value={pickerValue(day ?? today, time ?? DEFAULT_TIME)}
                  onValueChange={onPicked}
                  onDismiss={() => setPicking(null)}
                />
              )}
            </ScrollView>
          ) : (
            <View style={styles.fields}>
              <FolderPicker
                prefix="pick-folder"
                folders={folders}
                picked={folder}
                onPick={setFolder}
                disabled={save.isPending}
              />
              <Input
                testID="note-folder"
                accessibilityLabel="Folder"
                value={folder === DEFAULT_FOLDER ? '' : folder}
                onChangeText={setFolder}
                editable={!save.isPending}
                maxLength={FOLDER_MAX}
                placeholder="Ya naye folder ka naam"
              />
            </View>
          )}

          <Input
            testID="note-body"
            accessibilityLabel="Note"
            value={body}
            onChangeText={setBody}
            editable={!save.isPending}
            multiline
            placeholder="Yahan likho…"
            style={styles.body}
          />
        </>
      )}
    </NoteSheet>
  );
}

const styles = StyleSheet.create({
  fields: { paddingHorizontal: space.xl, paddingTop: space.md, gap: space.sm },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // The reminder's choices scroll on a short screen, leaving room for the note.
  panel: { flexGrow: 0, flexShrink: 1 },
  body: { flex: 1, marginHorizontal: space.xl, marginVertical: space.md, minHeight: space.xxxl * 2 },
});
