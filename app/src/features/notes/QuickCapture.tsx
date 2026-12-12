import { uuid } from 'expo';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { DEFAULT_FOLDER, noteFromText, noteProblem, tooLongMessage } from './logic';
import { closeUnlessDirty, NoteSheet } from './NoteSheet';
import { useQuickCapture } from './queries';

const SAVED_MS = 2500;

/**
 * The floating "+" button and the box it opens. Put it last inside a screen.
 * `inset` lifts it above the system navigation bar on screens without a tab bar.
 */
export function QuickCapture({ inset = 0 }: { inset?: number }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), SAVED_MS);
    return () => clearTimeout(timer);
  }, [saved]);

  return (
    <>
      {saved && (
        <View
          className="absolute left-4 right-24 rounded-lg bg-slate-800 px-4 py-3"
          style={{ bottom: 20 + inset }}>
          <Text className="text-white">{`Saved to ${DEFAULT_FOLDER}`}</Text>
        </View>
      )}
      <Pressable
        testID="quick-capture"
        accessibilityRole="button"
        accessibilityLabel="Quick capture"
        onPress={() => {
          setSaved(false);
          setOpen(true);
        }}
        className="absolute right-4 h-14 w-14 items-center justify-center rounded-full bg-blue-600"
        style={{ bottom: 16 + inset, elevation: 4 }}>
        <Text className="text-3xl text-white">+</Text>
      </Pressable>
      {open && (
        // Unmounted on close, so the next capture starts empty with a new id.
        <CaptureSheet
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            setSaved(true);
          }}
        />
      )}
    </>
  );
}

function CaptureSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const capture = useQuickCapture();
  const [id] = useState(() => uuid.v4());
  const [text, setText] = useState('');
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
      { text, id },
      {
        onSuccess: onSaved,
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
        <Text testID="capture-error" className="bg-red-50 px-4 py-2 text-red-700">
          Could not save. Your text is still here; check your internet and tap Save again.
        </Text>
      )}
      {problem === 'too-long' && draft && (
        <Text className="bg-red-50 px-4 py-2 text-red-700">
          {tooLongMessage(draft.body.length)}
        </Text>
      )}
      <TextInput
        ref={input}
        testID="capture-text"
        accessibilityLabel="Quick note"
        value={text}
        onChangeText={setText}
        editable={!capture.isPending}
        multiline
        textAlignVertical="top"
        placeholder={'First line is the title…'}
        placeholderTextColor="#94a3b8"
        className="m-4 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
      />
    </NoteSheet>
  );
}
