/** Where a note is saved: no folder, or one of the folders. */
import { Chip } from '@/components/ui/Chip';
import { ChipRow } from '@/components/ui/ChipRow';
import { PlusIcon } from '@/components/ui/icons';

import { folderLabel } from './logic';

type Props = {
  folders: string[];
  picked: string;
  onPick: (folder: string) => void;
  /** Each chip's test id is `${prefix}-${folder}`. */
  prefix: string;
  disabled?: boolean;
  /** Where a folder can be made from here: adds a "+ Naya folder" chip. */
  onNew?: () => void;
};

export function FolderPicker({ folders, picked, onPick, prefix, disabled, onNew }: Props) {
  return (
    <ChipRow testID={`${prefix}-row`}>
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
      {onNew && (
        <Chip
          testID={`${prefix}-new`}
          icon={PlusIcon}
          label="Naya folder"
          selected={false}
          onPress={onNew}
          disabled={disabled}
        />
      )}
    </ChipRow>
  );
}
