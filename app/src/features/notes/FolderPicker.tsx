/** Where a note is saved: no folder, or one of the folders. */
import { ScrollView, StyleSheet } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { space } from '@/theme/theme';

import { folderLabel } from './logic';

type Props = {
  folders: string[];
  picked: string;
  onPick: (folder: string) => void;
  /** Each chip's test id is `${prefix}-${folder}`. */
  prefix: string;
  disabled?: boolean;
};

export function FolderPicker({ folders, picked, onPick, prefix, disabled }: Props) {
  return (
    <ScrollView
      horizontal
      style={styles.folders}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.chips}>
      {folders.map((name) => (
        <Chip
          key={name}
          testID={`${prefix}-${name}`}
          accessibilityRole="radio"
          label={folderLabel(name)}
          selected={picked === name}
          onPress={() => onPick(name)}
          disabled={disabled}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  folders: { flexGrow: 0 },
  chips: { gap: space.sm },
});
