import type { PropsWithChildren } from 'react';
import { Alert, KeyboardAvoidingView, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { SurfaceContext } from '@/components/ui/surface';
import { color, space, stroke } from '@/theme/theme';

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
      <SurfaceContext value="top">
        <KeyboardAvoidingView behavior="padding" style={styles.fill}>
          <View style={[styles.sheet, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            <View style={styles.bar}>
              <Button testID={testIDs.cancel} variant="ghost" label="Cancel" onPress={onCancel} />
              <AppText variant="heading" numberOfLines={1} style={styles.title}>
                {title}
              </AppText>
              <Button
                testID={testIDs.save}
                label={saving ? 'Saving…' : 'Save'}
                disabled={!canSave}
                busy={saving}
                onPress={onSave}
              />
            </View>
            {children}
          </View>
        </KeyboardAvoidingView>
      </SurfaceContext>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, backgroundColor: color.top },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.divider,
  },
  title: { flex: 1, textAlign: 'center' },
});
