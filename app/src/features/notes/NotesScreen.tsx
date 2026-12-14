import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Banner, Toast } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ChipRow } from '@/components/ui/ChipRow';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { IconButton } from '@/components/ui/IconButton';
import { DotsThreeVerticalIcon, PlusIcon, SortAscendingIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { Press } from '@/components/ui/Press';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { TrashScreen } from '@/features/trash/TrashScreen';
import { failureKind, failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, motion, size, space } from '@/theme/theme';

import { FolderNameSheet } from './FolderNameSheet';
import { unlock, UNLOCK_PROBLEM, type Unlock } from './lock';
import { DEFAULT_FOLDER, shortName, SORT_LABELS, SORTS, type Note, type NoteSort } from './logic';
import { NoteCard } from './NoteCard';
import { NoteEditor } from './NoteEditor';
import { MoveMenu, NoteMenu, NotesMenu, SortMenu } from './NoteMenus';
import { useDeleteFolder, useDeleteNote, useEditNote, useFolders, useNotes, useRestoreNote } from './queries';
import { QuickCapture } from './QuickCapture';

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

/** The sheet showing: the "⋮", the sort order, a held note's menu, or where to move one. */
type Sheet = { kind: 'menu' } | { kind: 'sort' } | { kind: 'note' | 'move'; note: Note };

export function NotesScreen() {
  const today = useToday();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string>();
  const [sort, setSort] = useSort();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  // The note open in the editor. New notes are added with the "+" button.
  const [editing, setEditing] = useState<Note | null>(null);
  // `folder` is the one being renamed; `move` is a note to put into the new one.
  const [naming, setNaming] = useState<{ folder?: string; move?: Note } | null>(null);
  const [trash, setTrash] = useState(false);
  // The empty screen's button opens the same box as the "+".
  const [writing, setWriting] = useState(false);
  const [lockProblem, setLockProblem] = useState<Exclude<Unlock, 'ok'> | null>(null);
  // The note just deleted, while "Undo" shows.
  const [deleted, setDeleted] = useState<Note | null>(null);
  const folderData = useFolders();
  const folders = folderData.data ?? [DEFAULT_FOLDER];
  const named = folders.filter((name) => name !== DEFAULT_FOLDER);
  // A folder that has just been emptied or removed is gone, so fall back to all of them.
  const folder = picked !== undefined && named.includes(picked) ? picked : undefined;
  const list = useNotes(folder, search, sort);
  const remove = useDeleteNote();
  const putBack = useRestoreNote();
  const change = useEditNote();
  const removeFolder = useDeleteFolder();
  const entering = useEntering(list.data !== undefined);
  const close = () => setSheet(null);

  useEffect(() => {
    if (!deleted) return;
    const timer = setTimeout(() => setDeleted(null), motion.undoMs);
    return () => clearTimeout(timer);
  }, [deleted]);

  const open = async (note: Note) => {
    setLockProblem(null);
    if (note.locked) {
      const result = await unlock('Locked note kholo');
      if (result !== 'ok') return setLockProblem(result);
    }
    setEditing(note);
  };

  // No question first: "Undo" and Recently Deleted both bring it back.
  const deleteNote = (note: Note) => {
    putBack.reset();
    setDeleted(note);
    remove.mutate(note, {
      // Nothing was deleted, so there is nothing to undo.
      onError: () => setDeleted((shown) => (shown?.id === note.id ? null : shown)),
    });
  };

  const undo = () => {
    if (deleted) putBack.mutate(deleted);
    setDeleted(null);
  };

  // Both ways are checked: nobody locks a note they could not open again.
  const toggleLock = async (note: Note) => {
    setLockProblem(null);
    change.reset();
    const result = await unlock(note.locked ? 'Note ka lock hatao' : 'Note lock karo');
    if (result !== 'ok') return setLockProblem(result);
    change.mutate({ id: note.id, locked: !note.locked });
  };

  const move = (note: Note, to: string) => {
    change.reset();
    change.mutate({ id: note.id, folder: to });
  };

  const confirmDeleteFolder = (name: string) =>
    Alert.alert('Delete folder?', `"${name}" hatega. Iske notes Sab notes mein rahenge.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => removeFolder.mutate(name) },
    ]);

  const write = (label: string) => (
    <Button testID="empty-write" variant="ghost" icon={PlusIcon} label={label} onPress={() => setWriting(true)} />
  );

  const empty =
    search.trim() !== '' ? (
      <EmptyState
        mascot="thinking"
        title="Koi note match nahi hua."
        message="Doosra shabd try karo."
        action={<Button testID="clear-search" variant="ghost" label="Search saaf karo" onPress={() => setSearch('')} />}
      />
    ) : folder !== undefined ? (
      <EmptyState mascot="happy" title="Is folder mein abhi kuch nahi." action={write('Note likho')} />
    ) : (
      <EmptyState
        mascot="happy"
        title="Abhi koi note nahi hai."
        message="Idea, list ya yaad rakhne wali baat. Pehli line title banegi."
        action={write('Pehla note likho')}
      />
    );

  return (
    <Screen>
      <ScreenHeader
        title="Notes"
        action={
          <IconButton
            testID="notes-menu"
            icon={DotsThreeVerticalIcon}
            label="More options"
            onPress={() => setSheet({ kind: 'menu' })}
          />
        }
      />

      <View style={styles.search}>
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
            label={`${shortName(name)} · ${folderData.counts.get(name.toLowerCase()) ?? 0}`}
            selected={folder === name}
            onPress={() => setPicked(name)}
          />
        ))}
        <Chip
          testID="add-folder"
          icon={PlusIcon}
          label=""
          accessibilityLabel="Naya folder"
          selected={false}
          onPress={() => setNaming({})}
        />
      </ChipRow>

      <Press
        testID="sort-toggle"
        accessibilityLabel={`Sort: ${SORT_LABELS[sort]}`}
        onPress={() => setSheet({ kind: 'sort' })}
        containerStyle={styles.sort}
        style={styles.sortFace}>
        <SortAscendingIcon size={size.iconSmall} color={color.text2} />
        <AppText variant="caption" tone="text2">
          {SORT_LABELS[sort]}
        </AppText>
      </Press>

      {remove.isError && (
        <Banner>
          {failureText(remove.error, 'Delete nahi hua.', 'Delete nahi hua. Internet check karo.')}
        </Banner>
      )}
      {putBack.isError && <Banner>Wapas nahi aaya. Recently Deleted se wapas lao.</Banner>}
      {change.isError && (
        <Banner>
          {failureText(change.error, 'Change save nahi hua.', 'Change save nahi hua. Internet check karo.')}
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
          ListEmptyComponent={empty}
          renderItem={({ item, index }) => (
            <Enter index={index} entering={entering}>
              <NoteCard
                note={item}
                today={today}
                onOpen={() => void open(item)}
                onDelete={() => deleteNote(item)}
                onLock={() => void toggleLock(item)}
                onMove={() => setSheet({ kind: 'move', note: item })}
                onMenu={() => setSheet({ kind: 'note', note: item })}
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

      {/* Above the "+" and the message it leaves, so that neither covers the other. */}
      {deleted && (
        <View style={[styles.undo, { bottom: size.fabClearance + insets.bottom }]}>
          <Toast action={{ testID: 'undo-delete', label: 'Undo', onPress: undo }}>Note delete hua</Toast>
        </View>
      )}

      {/* A new note joins the folder being looked at, so that it does not seem to vanish. */}
      <QuickCapture inset={insets.bottom} folder={folder} open={writing} onClose={() => setWriting(false)} />

      {sheet?.kind === 'menu' && (
        <NotesMenu
          sort={sort}
          onSort={setSort}
          folder={folder}
          onNewFolder={() => setNaming({})}
          onTrash={() => setTrash(true)}
          onRename={(name) => setNaming({ folder: name })}
          onDeleteFolder={confirmDeleteFolder}
          onClose={close}
        />
      )}
      {sheet?.kind === 'sort' && <SortMenu sort={sort} onSort={setSort} onClose={close} />}
      {sheet?.kind === 'note' && (
        <NoteMenu
          note={sheet.note}
          onLock={() => void toggleLock(sheet.note)}
          onMove={() => setSheet({ kind: 'move', note: sheet.note })}
          onDelete={() => deleteNote(sheet.note)}
          onClose={close}
        />
      )}
      {sheet?.kind === 'move' && (
        <MoveMenu
          note={sheet.note}
          folders={folders}
          onMove={(to) => move(sheet.note, to)}
          onNewFolder={() => setNaming({ move: sheet.note })}
          onClose={close}
        />
      )}

      {editing && <NoteEditor note={editing} folders={folders} onClose={() => setEditing(null)} />}
      {naming && (
        <FolderNameSheet
          folder={naming.folder}
          folders={folders}
          onClose={() => setNaming(null)}
          onDone={(name) => {
            setNaming(null);
            if (naming.move) move(naming.move, name);
            else setPicked(name);
          }}
        />
      )}
      {trash && <TrashScreen onClose={() => setTrash(false)} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  search: { paddingHorizontal: space.xl, paddingTop: space.xs },
  chips: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.xs },
  sort: { alignSelf: 'flex-start', marginHorizontal: space.xl, marginBottom: space.xs },
  sortFace: { minHeight: size.touch, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  undo: { position: 'absolute', left: space.lg, right: space.lg },
});
