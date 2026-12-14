import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ChipRow } from '@/components/ui/ChipRow';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { IconButton } from '@/components/ui/IconButton';
import {
  BellIcon,
  FolderPlusIcon,
  LockSimpleIcon,
  SortAscendingIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { Row } from '@/components/ui/Row';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { TrashScreen } from '@/features/trash/TrashScreen';
import { formatDue } from '@/features/tasks/logic';
import { failureKind, failureText } from '@/lib/errors';
import { REPEAT_LABELS } from '@/lib/repeat';
import { useToday } from '@/lib/useToday';
import { color, size, space } from '@/theme/theme';

import { FolderNameSheet } from './FolderNameSheet';
import { unlock, UNLOCK_PROBLEM, type Unlock } from './lock';
import {
  cut,
  DEFAULT_FOLDER,
  folderLabel,
  formatUpdated,
  nextReminder,
  noteName,
  SORT_LABELS,
  SORTS,
  type Note,
  type NoteSort,
} from './logic';
import { NoteEditor } from './NoteEditor';
import { useDeleteFolder, useDeleteNote, useFolders, useNotes } from './queries';
import { QuickCapture } from './QuickCapture';

const PREVIEW = 200;
const SORT_KEY = 'notes.sort';

/** The order chosen last time, kept on the phone. */
function useSort(): [NoteSort, (sort: NoteSort) => void] {
  const [sort, setSort] = useState<NoteSort>('latest');
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(SORT_KEY)
      .then((saved) => {
        const known = SORTS.find((one) => one === saved);
        if (live && known) setSort(known);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const choose = (next: NoteSort) => {
    setSort(next);
    AsyncStorage.setItem(SORT_KEY, next).catch(() => {});
  };
  return [sort, choose];
}

export function NotesScreen() {
  const today = useToday();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string>();
  const [sort, setSort] = useSort();
  const [sorting, setSorting] = useState(false);
  // The note open in the editor. New notes are added with the "+" button.
  const [editing, setEditing] = useState<Note | null>(null);
  // `folder` is absent for a new one.
  const [naming, setNaming] = useState<{ folder?: string } | null>(null);
  const [trash, setTrash] = useState(false);
  const [lockProblem, setLockProblem] = useState<Exclude<Unlock, 'ok'> | null>(null);
  const folderData = useFolders();
  const folders = folderData.data ?? [DEFAULT_FOLDER];
  const named = folders.filter((name) => name !== DEFAULT_FOLDER);
  // A folder that has just been emptied or removed is gone, so fall back to all of them.
  const folder = picked !== undefined && named.includes(picked) ? picked : undefined;
  const list = useNotes(folder, search, sort);
  const remove = useDeleteNote();
  const removeFolder = useDeleteFolder();
  const entering = useEntering(list.data !== undefined);
  const filtered = search.trim() !== '' || folder !== undefined;

  const open = async (note: Note) => {
    setLockProblem(null);
    if (note.locked) {
      const result = await unlock('Locked note kholo');
      if (result !== 'ok') return setLockProblem(result);
    }
    setEditing(note);
  };

  const confirmDelete = (note: Note) =>
    Alert.alert('Delete note?', `${noteName(note)}\n30 din tak Recently Deleted mein rahega.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(note) },
    ]);

  const confirmDeleteFolder = (name: string) =>
    Alert.alert('Delete folder?', `"${name}" hatega. Iske notes Sab notes mein rahenge.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => removeFolder.mutate(name) },
    ]);

  return (
    <Screen topInset={false}>
      <View style={styles.top}>
        <Input
          testID="notes-search"
          accessibilityLabel="Search notes"
          value={search}
          onChangeText={setSearch}
          placeholder="Search"
        />
      </View>

      <ChipRow testID="folder-chips" contentStyle={styles.chips}>
        <Chip
          testID="filter-all"
          label={`Sab notes · ${folderData.total}`}
          selected={folder === undefined}
          onPress={() => setPicked(undefined)}
        />
        {named.map((name) => (
          <Chip
            key={name}
            testID={`filter-folder-${name}`}
            label={`${name} · ${folderData.counts.get(name.toLowerCase()) ?? 0}`}
            selected={folder === name}
            onPress={() => setPicked(name)}
          />
        ))}
      </ChipRow>

      <View style={styles.tools}>
        <Button
          testID="new-folder"
          variant="ghost"
          icon={FolderPlusIcon}
          label="Folder"
          accessibilityLabel="Naya folder"
          onPress={() => setNaming({})}
        />
        <Button
          testID="sort-toggle"
          variant="ghost"
          icon={SortAscendingIcon}
          label={SORT_LABELS[sort]}
          accessibilityLabel={`Sort: ${SORT_LABELS[sort]}`}
          onPress={() => setSorting((shown) => !shown)}
        />
        <Button
          testID="open-trash"
          variant="ghost"
          icon={TrashIcon}
          label="Deleted"
          accessibilityLabel="Recently Deleted"
          onPress={() => setTrash(true)}
        />
        {folder !== undefined && (
          <>
            <Button
              testID="rename-folder"
              variant="ghost"
              label="Rename folder"
              onPress={() => setNaming({ folder })}
            />
            <Button
              testID="delete-folder"
              variant="ghost"
              label="Delete folder"
              onPress={() => confirmDeleteFolder(folder)}
            />
          </>
        )}
      </View>
      {sorting && (
        <View style={styles.tools}>
          {SORTS.map((one) => (
            <Chip
              key={one}
              testID={`sort-${one}`}
              accessibilityRole="radio"
              label={SORT_LABELS[one]}
              selected={sort === one}
              onPress={() => {
                setSort(one);
                setSorting(false);
              }}
            />
          ))}
        </View>
      )}

      {remove.isError && (
        <Banner>
          {failureText(remove.error, 'Delete nahi hua.', 'Delete nahi hua. Internet check karo.')}
        </Banner>
      )}
      {removeFolder.isError && (
        <Banner>
          {failureText(removeFolder.error, 'Folder delete nahi hua.', 'Folder delete nahi hua. Internet check karo.')}
        </Banner>
      )}
      {lockProblem && <Banner tone="warning">{UNLOCK_PROBLEM[lockProblem]}</Banner>}
      {list.isError && list.data && (
        <Banner tone={failureKind(list.error) === 'network' ? 'offline' : 'warning'}>
          Refresh nahi hua. Neeche kheench ke dobara try karo.
        </Banner>
      )}

      {list.data ? (
        <FlatList
          testID="notes-list"
          // Takes what is left below the chips, however long the list is.
          style={styles.fill}
          data={list.data}
          keyExtractor={(note) => note.id}
          keyboardShouldPersistTaps="handled"
          // Room to scroll the last note out from under the "+" button.
          contentContainerStyle={{ paddingBottom: size.fabClearance + insets.bottom }}
          refreshControl={
            <RefreshControl
              refreshing={list.isRefetching}
              onRefresh={() => void list.refetch()}
              colors={[color.gold]}
              progressBackgroundColor={color.raised}
            />
          }
          ListEmptyComponent={
            filtered ? (
              <EmptyState mascot="thinking" title="Koi note match nahi hua." />
            ) : (
              <EmptyState mascot="happy" title="Abhi koi note nahi hai." />
            )
          }
          renderItem={({ item, index }) => (
            <Enter index={index} entering={entering}>
              <NoteRow
                note={item}
                today={today}
                onOpen={() => void open(item)}
                onDelete={() => confirmDelete(item)}
              />
            </Enter>
          )}
        />
      ) : (
        <View style={styles.fill}>
          {list.isError ? (
            <EmptyState
              mascot="sleepy"
              title="Notes load nahi hue."
              action={
                <Button
                  testID="notes-retry"
                  variant="ghost"
                  label="Phir try karo"
                  onPress={() => void list.refetch()}
                />
              }
            />
          ) : (
            <Skeleton testID="notes-loading" />
          )}
        </View>
      )}

      {/* A new note joins the folder being looked at, so that it does not seem to vanish. */}
      <QuickCapture inset={insets.bottom} folder={folder} />

      {editing && <NoteEditor note={editing} folders={folders} onClose={() => setEditing(null)} />}
      {naming && (
        <FolderNameSheet
          folder={naming.folder}
          folders={folders}
          onClose={() => setNaming(null)}
          onDone={(name) => {
            setNaming(null);
            setPicked(name);
          }}
        />
      )}
      {trash && <TrashScreen onClose={() => setTrash(false)} />}
    </Screen>
  );
}

type RowProps = { note: Note; today: string; onOpen: () => void; onDelete: () => void };

function NoteRow({ note, today, onOpen, onDelete }: RowProps) {
  const name = noteName(note);
  const reminder = nextReminder(note, Date.now());
  const repeat = note.remind_repeat ?? 'none';
  const updated = formatUpdated(note.updated_at, today);
  return (
    <Row
      testID={`note-row-${note.id}`}
      onPress={onOpen}
      accessibilityLabel={note.locked ? `Locked note, ${name}` : undefined}
      trailing={
        <IconButton
          testID={`delete-${note.id}`}
          icon={TrashIcon}
          label={`Delete ${name}`}
          onPress={onDelete}
        />
      }>
      <View style={styles.fill}>
        <View style={styles.line}>
          {note.locked && <LockSimpleIcon size={size.iconSmall} color={color.yellow} weight="fill" />}
          <AppText variant="strong" numberOfLines={1} style={styles.shrink}>
            {note.title || (note.locked ? 'Locked note' : '(No title)')}
          </AppText>
        </View>
        {/* A locked note's text is never drawn here. */}
        {!note.locked && note.body !== '' && (
          <AppText variant="label" tone="text2" numberOfLines={2}>
            {cut(note.body, PREVIEW)}
          </AppText>
        )}
        {reminder !== null && (
          <View style={styles.line}>
            <BellIcon size={size.iconSmall} color={color.text2} />
            <AppText variant="caption" tone="text2" style={styles.shrink}>
              {`${formatDue(new Date(reminder).toISOString(), today)}${repeat === 'none' ? '' : ` · ${REPEAT_LABELS[repeat]}`}`}
            </AppText>
          </View>
        )}
        <AppText variant="caption" tone="text2">
          {note.folder === DEFAULT_FOLDER ? updated : `${folderLabel(note.folder)} · ${updated}`}
        </AppText>
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  top: { paddingHorizontal: space.xl, paddingTop: space.sm },
  chips: { paddingHorizontal: space.xl, paddingVertical: space.md },
  tools: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingBottom: space.sm,
  },
});
