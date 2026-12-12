import type { PropsWithChildren } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Closes at once if nothing would be lost, and asks first if something would. */
export function closeUnlessDirty(dirty: boolean, onClose: () => void) {
  if (!dirty) return onClose();
  Alert.alert('Discard changes?', 'What you typed is not saved.', [
    { text: 'Keep editing', style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: onClose },
  ]);
}

type Props = PropsWithChildren<{
  /** "note" gives the test ids note-editor, save-note, cancel-note. */
  testIDs: { sheet: string; save: string; cancel: string };
  title: string;
  canSave: boolean;
  saving: boolean;
  onSave: () => void;
  /** The Cancel button and the Android back button. */
  onCancel: () => void;
  onShow?: () => void;
}>;

/** A full screen over everything, with Cancel and Save at the top, clear of the keyboard. */
export function NoteSheet(props: Props) {
  const { testIDs, title, canSave, saving, onSave, onCancel, onShow, children } = props;
  const insets = useSafeAreaInsets();

  return (
    <Modal
      testID={testIDs.sheet}
      visible
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={onShow}
      onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View
          className="flex-1 bg-white"
          style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View className="flex-row items-center border-b border-slate-100 px-2 py-2">
            <Pressable
              testID={testIDs.cancel}
              accessibilityRole="button"
              onPress={onCancel}
              className="px-3 py-2">
              <Text className="text-base text-slate-600">Cancel</Text>
            </Pressable>
            <Text className="flex-1 text-center text-base font-semibold text-slate-900">{title}</Text>
            <Pressable
              testID={testIDs.save}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canSave }}
              disabled={!canSave}
              onPress={onSave}
              className={`rounded-lg bg-blue-600 px-4 py-2 ${canSave ? '' : 'opacity-50'}`}>
              <Text className="text-base font-semibold text-white">
                {saving ? 'Saving…' : 'Save'}
              </Text>
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
