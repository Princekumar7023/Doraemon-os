import { useState } from 'react';
import { Alert, FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { IconButton } from '@/components/ui/IconButton';
import { TrashIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { Row } from '@/components/ui/Row';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { failureKind, failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, size, space } from '@/theme/theme';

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
  const entering = useEntering(list.data !== undefined);
  const filtered = search.trim() !== '' || folder !== undefined;

  const confirmDelete = (note: Note) =>
    Alert.alert('Delete note?', cut(note.title || note.body, 100), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(note) },
    ]);

  return (
    <Screen topInset={false}>
      <View style={styles.top}>
        <View style={styles.fill}>
          <Input
            testID="notes-search"
            accessibilityLabel="Search notes"
            value={search}
            onChangeText={setSearch}
            placeholder="Search"
          />
        </View>
        <Button
          testID="new-note"
          variant="ghost"
          label="New note"
          onPress={() => setEditing({ note: null })}
        />
      </View>

      <ScrollView
        horizontal
        style={styles.folders}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.chips}>
        <Chip
          testID="filter-all"
          label="All"
          selected={folder === undefined}
          onPress={() => setPicked(undefined)}
        />
        {folders.map((name) => (
          <Chip
            key={name}
            testID={`filter-folder-${name}`}
            label={name}
            selected={folder === name}
            onPress={() => setPicked(name)}
          />
        ))}
      </ScrollView>

      {remove.isError && (
        <Banner>
          {failureText(remove.error, 'Delete nahi hua.', 'Delete nahi hua. Internet check karo.')}
        </Banner>
      )}
      {list.isError && list.data && (
        <Banner tone={failureKind(list.error) === 'network' ? 'offline' : 'warning'}>
          Refresh nahi hua. Neeche kheench ke dobara try karo.
        </Banner>
      )}

      {list.data ? (
        <FlatList
          data={list.data}
          keyExtractor={(note) => note.id}
          keyboardShouldPersistTaps="handled"
          // Room to scroll the last note out from under the "+" button.
          contentContainerStyle={{ paddingBottom: size.fabClearance + insets.bottom }}
          refreshControl={
            <RefreshControl
              refreshing={list.isRefetching}
              onRefresh={() => void list.refetch()}
              colors={[color.yellow]}
              progressBackgroundColor={color.higher}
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
                onOpen={() => setEditing({ note: item })}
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

      <QuickCapture inset={insets.bottom} />

      {editing && (
        <NoteEditor
          note={editing.note}
          initialFolder={folder ?? DEFAULT_FOLDER}
          folders={folders}
          onClose={() => setEditing(null)}
        />
      )}
    </Screen>
  );
}

type RowProps = { note: Note; today: string; onOpen: () => void; onDelete: () => void };

function NoteRow({ note, today, onOpen, onDelete }: RowProps) {
  const name = cut(note.title || note.body, 100);
  return (
    <Row
      testID={`note-row-${note.id}`}
      onPress={onOpen}
      trailing={
        <IconButton
          testID={`delete-${note.id}`}
          icon={TrashIcon}
          label={`Delete ${name}`}
          onPress={onDelete}
        />
      }>
      <View style={styles.fill}>
        <AppText variant="strong" numberOfLines={1}>
          {note.title || '(No title)'}
        </AppText>
        {note.body !== '' && (
          <AppText variant="label" tone="text2" numberOfLines={2}>
            {cut(note.body, PREVIEW)}
          </AppText>
        )}
        <AppText variant="caption" tone="text2">
          {`${note.folder} · ${formatUpdated(note.updated_at, today)}`}
        </AppText>
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
  },
  folders: { flexGrow: 0 },
  chips: { gap: space.sm, paddingHorizontal: space.xl, paddingVertical: space.md },
});
