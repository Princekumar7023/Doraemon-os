import { uuid } from 'expo';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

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
        <Text testID="note-error" className="bg-red-50 px-4 py-2 text-red-700">
          Could not save. Your text is still here; check your internet and tap Save again.
        </Text>
      )}
      {problem === 'too-long' && (
        <Text className="bg-red-50 px-4 py-2 text-red-700">{tooLongMessage(body.length)}</Text>
      )}
      {problem === 'empty' && note && (
        <Text className="bg-amber-50 px-4 py-2 text-amber-800">
          A note needs a title or some text.
        </Text>
      )}

      <View className="px-4 pt-3">
        <TextInput
          ref={titleInput}
          testID="note-title"
          accessibilityLabel="Title"
          value={title}
          onChangeText={setTitle}
          editable={!save.isPending}
          maxLength={TITLE_MAX}
          placeholder="Title"
          placeholderTextColor="#94a3b8"
          className="mb-2 rounded-lg border border-slate-300 px-3 py-2 text-lg text-slate-900"
        />
        <TextInput
          testID="note-folder"
          accessibilityLabel="Folder"
          value={folder}
          onChangeText={setFolder}
          editable={!save.isPending}
          maxLength={FOLDER_MAX}
          placeholder="Folder (Inbox)"
          placeholderTextColor="#94a3b8"
          className="mb-2 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
        />
        <ScrollView
          horizontal
          className="mb-2 grow-0"
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-2">
          {folders.map((name) => (
            <Pressable
              key={name}
              testID={`pick-folder-${name}`}
              accessibilityRole="button"
              accessibilityState={{ selected: folder === name }}
              onPress={() => setFolder(name)}
              disabled={save.isPending}
              className={`rounded-full border px-3 py-1 ${
                folder === name ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
              }`}>
              <Text className={folder === name ? 'font-semibold text-white' : 'text-slate-700'}>
                {name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <TextInput
        testID="note-body"
        accessibilityLabel="Note"
        value={body}
        onChangeText={setBody}
        editable={!save.isPending}
        multiline
        textAlignVertical="top"
        placeholder="Write here…"
        placeholderTextColor="#94a3b8"
        className="mx-4 mb-3 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
      />
    </NoteSheet>
  );
}
