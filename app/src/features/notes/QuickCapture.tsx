import { uuid } from 'expo';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Banner, Toast } from '@/components/ui/Banner';
import { Fab } from '@/components/ui/Button';
import { PlusIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { failureText } from '@/lib/errors';
import { motion, size, space } from '@/theme/theme';

import { FolderPicker } from './FolderPicker';
import { DEFAULT_FOLDER, folderLabel, noteFromText, noteProblem, tooLongMessage } from './logic';
import { closeUnlessDirty, NoteSheet } from './NoteSheet';
import { useFolders, useQuickCapture } from './queries';

type Props = {
  inset?: number;
  folder?: string;
  /** True when something else on the screen asks for the box; `onClose` then puts it back. */
  open?: boolean;
  onClose?: () => void;
};

/**
 * The floating "+" button and the box it opens. Put it last inside a screen.
 * `inset` lifts it above the system navigation bar on screens without a tab bar.
 */
export function QuickCapture(props: Props) {
  const { inset = 0, folder = DEFAULT_FOLDER, open: asked = false, onClose } = props;
  const [tapped, setTapped] = useState(false);
  const open = tapped || asked;
  const close = () => {
    setTapped(false);
    onClose?.();
  };
  // The folder the last capture went to, while the message about it shows.
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(null), motion.toastMs);
    return () => clearTimeout(timer);
  }, [saved]);

  return (
    <>
      {saved && (
        <View style={[styles.toast, { bottom: space.xl + inset }]}>
          <Toast>{`Saved to ${folderLabel(saved)}`}</Toast>
        </View>
      )}
      <Fab
        testID="quick-capture"
        icon={PlusIcon}
        label="Quick capture"
        onPress={() => {
          setSaved(null);
          setTapped(true);
        }}
        style={[styles.fab, { bottom: space.lg + inset }]}
      />
      {open && (
        // Unmounted on close, so the next capture starts empty with a new id.
        <CaptureSheet
          folder={folder}
          onClose={close}
          onSaved={(into) => {
            close();
            setSaved(into);
          }}
        />
      )}
    </>
  );
}

type SheetProps = { folder: string; onClose: () => void; onSaved: (folder: string) => void };

function CaptureSheet({ folder, onClose, onSaved }: SheetProps) {
  const capture = useQuickCapture();
  const [id] = useState(() => uuid.v4());
  const [text, setText] = useState('');
  const folders = useFolders().data;
  const [into, setInto] = useState(folder);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  // Set before React re-renders, so a second tap on Save is ignored.
  const saving = useRef(false);

  const draft = noteFromText(text);
  const problem = draft ? noteProblem(draft) : 'empty';
  const canSave = problem === null && !capture.isPending;

  const submit = () => {
    if (!canSave || saving.current) return;
    saving.current = true;
    capture.mutate(
      { text, id, folder: into },
      {
        onSuccess: () => onSaved(into),
        onError: () => {
          saving.current = false;
        },
      },
    );
  };

  return (
    <NoteSheet
      testIDs={{ sheet: 'capture-sheet', save: 'capture-save', cancel: 'capture-cancel' }}
      title="Quick capture"
      canSave={canSave}
      saving={capture.isPending}
      onSave={submit}
      onCancel={() => closeUnlessDirty(draft !== null, onClose)}
      // autoFocus does not open the keyboard inside an Android Modal.
      onShow={() => setTimeout(() => input.current?.focus(), 100)}>
      {capture.isError && (
        <Banner testID="capture-error">
          {failureText(
            capture.error,
            'Save nahi hua. Aapka text yahin safe hai.',
            'Save nahi hua. Aapka text yahin safe hai; internet check karke Save dabao.',
          )}
        </Banner>
      )}
      {problem === 'too-long' && draft && <Banner>{tooLongMessage(draft.body.length)}</Banner>}
      {folders && folders.length > 1 && (
        <View style={styles.folders}>
          <FolderPicker
            prefix="capture-folder"
            folders={folders}
            picked={into}
            onPick={setInto}
            disabled={capture.isPending}
          />
        </View>
      )}
      <Input
        ref={input}
        testID="capture-text"
        accessibilityLabel="Quick note"
        value={text}
        onChangeText={setText}
        editable={!capture.isPending}
        multiline
        placeholder="Pehli line title banegi…"
        style={styles.text}
      />
    </NoteSheet>
  );
}

const styles = StyleSheet.create({
  // Stops short of the "+" button.
  toast: { position: 'absolute', left: space.lg, right: size.fabClearance },
  fab: { position: 'absolute', right: space.lg },
  folders: { paddingHorizontal: space.xl, paddingTop: space.md },
  text: { flex: 1, margin: space.xl },
});
