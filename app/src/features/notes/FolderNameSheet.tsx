/** Naming a new folder, or renaming one. */
import { uuid } from 'expo';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Banner } from '@/components/ui/Banner';
import { Input } from '@/components/ui/Input';
import { failureText } from '@/lib/errors';
import { space } from '@/theme/theme';

import { FOLDER_MAX, folderProblem } from './logic';
import { closeUnlessDirty, NoteSheet } from './NoteSheet';
import { useCreateFolder, useRenameFolder } from './queries';

type Props = {
  /** The folder being renamed; leave out to make a new one. */
  folder?: string;
  folders: string[];
  onDone: (name: string) => void;
  onClose: () => void;
};

export function FolderNameSheet({ folder, folders, onDone, onClose }: Props) {
  const create = useCreateFolder();
  const rename = useRenameFolder();
  const write = folder ? rename : create;
  const [id] = useState(() => uuid.v4());
  const [name, setName] = useState(folder ?? '');
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const saving = useRef(false);

  // Its own name in other letters is a rename too.
  const others = folders.filter((one) => one !== folder);
  const problem = folderProblem(name, others);
  const dirty = name !== (folder ?? '');
  const canSave = problem === null && dirty && !write.isPending;

  const submit = () => {
    if (!canSave || saving.current) return;
    saving.current = true;
    const options = {
      onSuccess: () => onDone(name.trim()),
      onError: () => {
        saving.current = false;
      },
    };
    if (folder) rename.mutate({ from: folder, to: name }, options);
    else create.mutate({ id, name }, options);
  };

  return (
    <NoteSheet
      testIDs={{ sheet: 'folder-sheet', save: 'folder-save', cancel: 'folder-cancel' }}
      title={folder ? 'Folder ka naam' : 'Naya folder'}
      canSave={canSave}
      saving={write.isPending}
      onSave={submit}
      onCancel={() => closeUnlessDirty(dirty, onClose)}
      onShow={() => setTimeout(() => input.current?.focus(), 100)}>
      {write.isError && (
        <Banner testID="folder-error">
          {failureText(write.error, 'Folder save nahi hua.', 'Folder save nahi hua. Internet check karo.')}
        </Banner>
      )}
      {/* Not while saving: the new folder is then in the list, and would be called taken. */}
      {problem && dirty && !write.isPending && !write.isSuccess && <Banner tone="warning">{problem}</Banner>}
      <View style={styles.box}>
        <Input
          ref={input}
          testID="folder-name"
          accessibilityLabel="Folder ka naam"
          value={name}
          onChangeText={setName}
          maxLength={FOLDER_MAX}
          placeholder="Folder ka naam"
          returnKeyType="done"
          onSubmitEditing={submit}
        />
      </View>
    </NoteSheet>
  );
}

const styles = StyleSheet.create({ box: { padding: space.xl } });
