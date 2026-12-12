import { uuid } from 'expo';
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Banner } from '@/components/ui/Banner';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import { failureText } from '@/lib/errors';
import { space } from '@/theme/theme';

import {
  cleanDraft,
  FOLDER_MAX,
  noteProblem,
  TITLE_MAX,
  tooLongMessage,
  type Note,
} from './logic';
import { closeUnlessDirty, NoteSheet } from './NoteSheet';
import { useSaveNote } from './queries';

type Props = {
  /** null for a new note. */
  note: Note | null;
  /** The folder a new note starts in. */
  initialFolder: string;
  folders: string[];
  onClose: () => void;
};

export function NoteEditor({ note, initialFolder, folders, onClose }: Props) {
  const save = useSaveNote();
  const [id] = useState(() => note?.id ?? uuid.v4());
  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const [folder, setFolder] = useState(note?.folder ?? initialFolder);
  const titleInput = useRef<ComponentRef<typeof TextInput>>(null);
  // Set before React re-renders, so a second tap on Save is ignored.
  const saving = useRef(false);

  const draft = { title, body, folder };
  const problem = noteProblem(draft);
  const dirty = note
    ? title !== note.title || body !== note.body || folder !== note.folder
    : title.trim() !== '' || body.trim() !== '';
  const canSave = problem === null && !save.isPending;

  const submit = () => {
    if (!canSave || saving.current) return;
    if (note && !dirty) return onClose();
    saving.current = true;
    save.mutate(
      { id, ...cleanDraft(draft, folders) },
      {
        onSuccess: onClose,
        onError: () => {
          saving.current = false;
        },
      },
    );
  };

  return (
    <NoteSheet
      testIDs={{ sheet: 'note-editor', save: 'save-note', cancel: 'cancel-note' }}
      title={note ? 'Edit note' : 'New note'}
      canSave={canSave}
      saving={save.isPending}
      onSave={submit}
      onCancel={() => closeUnlessDirty(dirty, onClose)}
      // autoFocus does not open the keyboard inside an Android Modal.
      onShow={() => {
        if (!note) setTimeout(() => titleInput.current?.focus(), 100);
      }}>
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
      {problem === 'empty' && note && (
        <Banner tone="warning">Note mein title ya kuch text chahiye.</Banner>
      )}

      <View style={styles.fields}>
        <Input
          ref={titleInput}
          testID="note-title"
          accessibilityLabel="Title"
          variant="heading"
          value={title}
          onChangeText={setTitle}
          editable={!save.isPending}
          maxLength={TITLE_MAX}
          placeholder="Title"
        />
        <Input
          testID="note-folder"
          accessibilityLabel="Folder"
          value={folder}
          onChangeText={setFolder}
          editable={!save.isPending}
          maxLength={FOLDER_MAX}
          placeholder="Folder (Inbox)"
        />
        <ScrollView
          horizontal
          style={styles.folders}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chips}>
          {folders.map((name) => (
            <Chip
              key={name}
              testID={`pick-folder-${name}`}
              label={name}
              selected={folder === name}
              onPress={() => setFolder(name)}
              disabled={save.isPending}
            />
          ))}
        </ScrollView>
      </View>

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
    </NoteSheet>
  );
}

const styles = StyleSheet.create({
  fields: { paddingHorizontal: space.xl, paddingTop: space.md, gap: space.sm },
  folders: { flexGrow: 0, marginBottom: space.sm },
  chips: { gap: space.sm },
  body: { flex: 1, marginHorizontal: space.xl, marginBottom: space.md },
});
