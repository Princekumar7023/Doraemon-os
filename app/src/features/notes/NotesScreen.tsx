import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToday } from '@/lib/useToday';

import { cut, DEFAULT_FOLDER, formatUpdated, type Note } from './logic';
import { NoteEditor } from './NoteEditor';
import { useDeleteNote, useFolders, useNotes } from './queries';
import { QuickCapture } from './QuickCapture';

const PREVIEW = 200;

export function NotesScreen() {
  const today = useToday();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string>();
  // null while closed; `note` is null for a new one.
  const [editing, setEditing] = useState<{ note: Note | null } | null>(null);
  const folders = useFolders().data ?? [DEFAULT_FOLDER];
  // A folder that has just been emptied is gone, so fall back to all of them.
  const folder = picked !== undefined && folders.includes(picked) ? picked : undefined;
  const list = useNotes(folder, search);
  const remove = useDeleteNote();

  const confirmDelete = (note: Note) =>
    Alert.alert('Delete note?', cut(note.title || note.body, 100), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(note) },
    ]);

  return (
    <View className="flex-1 bg-white">
      <View className="flex-row items-center gap-2 px-4 pt-3">
        <TextInput
          testID="notes-search"
          accessibilityLabel="Search notes"
          value={search}
          onChangeText={setSearch}
          placeholder="Search"
          placeholderTextColor="#94a3b8"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
        />
        <Pressable
          testID="new-note"
          accessibilityRole="button"
          onPress={() => setEditing({ note: null })}
          className="rounded-lg bg-blue-600 px-4 py-3">
          <Text className="font-semibold text-white">New note</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        className="grow-0"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-2 px-4 py-3">
        <FolderChip
          testID="filter-all"
          label="All"
          selected={folder === undefined}
          onPress={() => setPicked(undefined)}
        />
        {folders.map((name) => (
          <FolderChip
            key={name}
            testID={`filter-folder-${name}`}
            label={name}
            selected={folder === name}
            onPress={() => setPicked(name)}
          />
        ))}
      </ScrollView>

      {remove.isError && (
        <Text className="bg-red-50 px-4 py-2 text-red-700">
          Could not delete. Check your internet.
        </Text>
      )}
      {list.isError && list.data && (
        <Text className="bg-amber-50 px-4 py-2 text-amber-800">
          Could not refresh. Pull down to try again.
        </Text>
      )}

      {list.data ? (
        <FlatList
          data={list.data}
          keyExtractor={(note) => note.id}
          keyboardShouldPersistTaps="handled"
          // Room to scroll the last note out from under the "+" button.
          contentContainerStyle={{ paddingBottom: 88 + insets.bottom }}
          refreshControl={
            <RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />
          }
          ListEmptyComponent={
            <Text className="px-4 py-10 text-center text-slate-500">
              {search.trim() || folder !== undefined ? 'No notes match.' : 'No notes yet.'}
            </Text>
          }
          renderItem={({ item }) => (
            <Row
              note={item}
              today={today}
              onOpen={() => setEditing({ note: item })}
              onDelete={() => confirmDelete(item)}
            />
          )}
        />
      ) : (
        <View className="flex-1 items-center justify-center px-6">
          {list.isError ? (
            <>
              <Text className="mb-4 text-slate-600">Could not load your notes.</Text>
              <Pressable
                testID="notes-retry"
                accessibilityRole="button"
                onPress={() => void list.refetch()}
                className="rounded-lg border border-blue-600 px-5 py-2">
                <Text className="font-semibold text-blue-600">Try again</Text>
              </Pressable>
            </>
          ) : (
            <ActivityIndicator testID="notes-loading" size="large" />
          )}
        </View>
      )}

      <QuickCapture inset={insets.bottom} />

      {editing && (
        <NoteEditor
          note={editing.note}
          initialFolder={folder ?? DEFAULT_FOLDER}
          folders={folders}
          onClose={() => setEditing(null)}
        />
      )}
    </View>
  );
}

type ChipProps = { testID: string; label: string; selected: boolean; onPress: () => void };

function FolderChip({ testID, label, selected, onPress }: ChipProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`rounded-full border px-4 py-2 ${
        selected ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
      }`}>
      <Text className={selected ? 'font-semibold text-white' : 'text-slate-700'}>{label}</Text>
    </Pressable>
  );
}

type RowProps = { note: Note; today: string; onOpen: () => void; onDelete: () => void };

function Row({ note, today, onOpen, onDelete }: RowProps) {
  const name = cut(note.title || note.body, 100);
  return (
    <View className="flex-row items-center border-b border-slate-100 px-4">
      <Pressable
        testID={`note-row-${note.id}`}
        accessibilityRole="button"
        onPress={onOpen}
        className="flex-1 py-3 pr-2">
        <Text numberOfLines={1} className="text-base text-slate-900">
          {note.title || '(No title)'}
        </Text>
        {note.body !== '' && (
          <Text numberOfLines={2} className="text-sm text-slate-600">
            {cut(note.body, PREVIEW)}
          </Text>
        )}
        <Text className="text-xs text-slate-400">
          {`${note.folder} · ${formatUpdated(note.updated_at, today)}`}
        </Text>
      </Pressable>
      <Pressable
        testID={`delete-${note.id}`}
        accessibilityRole="button"
        accessibilityLabel={`Delete ${name}`}
        onPress={onDelete}
        className="py-3 pl-3">
        <Text className="text-sm text-red-600">Delete</Text>
      </Pressable>
    </View>
  );
}
