/** The sheets of the Notes screen: its "⋮", the sort order, a held note, and where to move it. */
import { ActionSheet, type SheetAction } from '@/components/ui/ActionSheet';
import {
  FolderPlusIcon,
  FolderSimpleIcon,
  LockSimpleIcon,
  LockSimpleOpenIcon,
  PencilSimpleIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { useDeletedCount } from '@/features/trash/queries';

import { folderLabel, noteName, SORT_LABELS, SORTS, type Note, type NoteSort } from './logic';

const sortActions = (sort: NoteSort, onSort: (next: NoteSort) => void): SheetAction[] =>
  SORTS.map((one) => ({
    key: `sort-${one}`,
    label: SORT_LABELS[one],
    selected: sort === one,
    onPress: () => onSort(one),
  }));

type MenuProps = {
  sort: NoteSort;
  onSort: (sort: NoteSort) => void;
  /** The folder being looked at, if one is. */
  folder?: string;
  onNewFolder: () => void;
  onTrash: () => void;
  onRename: (folder: string) => void;
  onDeleteFolder: (folder: string) => void;
  onClose: () => void;
};

export function NotesMenu(props: MenuProps) {
  const { sort, onSort, folder, onNewFolder, onTrash, onRename, onDeleteFolder, onClose } = props;
  // Asked only while the menu is open.
  const deleted = useDeletedCount();
  const ofFolder =
    folder === undefined
      ? []
      : [
          {
            title: folder,
            actions: [
              { key: 'rename-folder', label: 'Rename folder', icon: PencilSimpleIcon, onPress: () => onRename(folder) },
              { key: 'delete-folder', label: 'Delete folder', icon: TrashIcon, onPress: () => onDeleteFolder(folder) },
            ],
          },
        ];

  return (
    <ActionSheet
      testID="notes-menu-sheet"
      onClose={onClose}
      sections={[
        {
          actions: [
            { key: 'new-folder', label: 'Naya folder', icon: FolderPlusIcon, onPress: onNewFolder },
            { key: 'open-trash', label: 'Recently Deleted', icon: TrashIcon, count: deleted, onPress: onTrash },
          ],
        },
        ...ofFolder,
        { title: 'Sort', actions: sortActions(sort, onSort) },
      ]}
    />
  );
}

export function SortMenu(props: { sort: NoteSort; onSort: (sort: NoteSort) => void; onClose: () => void }) {
  return (
    <ActionSheet
      testID="sort-sheet"
      title="Sort"
      onClose={props.onClose}
      sections={[{ actions: sortActions(props.sort, props.onSort) }]}
    />
  );
}

type NoteMenuProps = {
  note: Note;
  onLock: () => void;
  onMove: () => void;
  onDelete: () => void;
  onClose: () => void;
};

export function NoteMenu({ note, onLock, onMove, onDelete, onClose }: NoteMenuProps) {
  return (
    <ActionSheet
      testID="note-menu-sheet"
      // A locked note without a title is "Locked note", never its words.
      title={noteName(note)}
      onClose={onClose}
      sections={[
        {
          actions: [
            {
              key: 'menu-lock',
              label: note.locked ? 'Unlock' : 'Lock',
              icon: note.locked ? LockSimpleOpenIcon : LockSimpleIcon,
              onPress: onLock,
            },
            { key: 'menu-move', label: 'Move to folder', icon: FolderSimpleIcon, onPress: onMove },
            { key: 'menu-delete', label: 'Delete', icon: TrashIcon, onPress: onDelete },
          ],
        },
      ]}
    />
  );
}

type MoveMenuProps = {
  note: Note;
  /** "Inbox" (no folder) first. */
  folders: string[];
  onMove: (folder: string) => void;
  onNewFolder: () => void;
  onClose: () => void;
};

export function MoveMenu({ note, folders, onMove, onNewFolder, onClose }: MoveMenuProps) {
  return (
    <ActionSheet
      testID="move-sheet"
      title="Kis folder mein?"
      onClose={onClose}
      sections={[
        {
          actions: folders.map((name) => ({
            key: `move-to-${name}`,
            label: folderLabel(name),
            selected: note.folder.toLowerCase() === name.toLowerCase(),
            onPress: () => {
              if (note.folder !== name) onMove(name);
            },
          })),
        },
        { actions: [{ key: 'move-new-folder', label: 'Naya folder', icon: FolderPlusIcon, onPress: onNewFolder }] },
      ]}
    />
  );
}
