/** One note in the list. Swiped left it is deleted; held, it opens its menu. */
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { BellIcon, LockSimpleIcon, TrashIcon } from '@/components/ui/icons';
import { Press, tick } from '@/components/ui/Press';
import { formatDue } from '@/features/tasks/logic';
import { REPEAT_LABELS } from '@/lib/repeat';
import { color, radius, semantic, size, space, stroke, tint } from '@/theme/theme';

import { cut, DEFAULT_FOLDER, formatUpdated, nextReminder, noteName, shortName, type Note } from './logic';

const PREVIEW = 200;

type Props = {
  note: Note;
  today: string;
  onOpen: () => void;
  onDelete: () => void;
  onLock: () => void;
  onMove: () => void;
  /** A long press: the same three choices, for those who do not swipe. */
  onMenu: () => void;
};

export function NoteCard({ note, today, onOpen, onDelete, onLock, onMove, onMenu }: Props) {
  const locked = note.locked ?? false;
  const swipe = useRef<SwipeableMethods>(null);
  // A locked note's text is never drawn or read out here.
  const preview = locked ? '' : cut(note.body, PREVIEW);
  const title = note.title || (locked ? 'Locked note' : '(No title)');
  const reminder = locked ? null : nextReminder(note, Date.now());
  const repeat = note.remind_repeat ?? 'none';
  const reminds =
    reminder === null
      ? ''
      : `Reminder ${formatDue(new Date(reminder).toISOString(), today)}${repeat === 'none' ? '' : `, ${REPEAT_LABELS[repeat]}`}`;
  const folder = note.folder === DEFAULT_FOLDER ? '' : note.folder;
  const updated = formatUpdated(note.updated_at, today);
  const spoken = locked
    ? `Locked note, ${noteName(note)}`
    : [title, preview, folder, updated, reminds].filter(Boolean).join(', ');

  const actions = { delete: onDelete, lock: onLock, move: onMove };

  return (
    <View style={styles.wrap}>
      <ReanimatedSwipeable
        ref={swipe}
        testID={`swipe-${note.id}`}
        friction={1}
        rightThreshold={size.swipeThreshold}
        overshootRight={false}
        // A drag to the right never starts: there is nothing on that side.
        dragOffsetFromLeft={Number.MAX_SAFE_INTEGER}
        renderRightActions={deletePanel}
        // There is only the right side, so opening at all is a swipe to the left.
        onSwipeableOpen={() => {
          // Closed again, so that a note which could not be deleted is not left swiped open.
          swipe.current?.close();
          onDelete();
        }}>
        <Press
          testID={`note-row-${note.id}`}
          accessibilityLabel={spoken}
          accessibilityActions={[
            { name: 'delete', label: 'Delete' },
            { name: 'lock', label: locked ? 'Unlock' : 'Lock' },
            { name: 'move', label: 'Move to folder' },
          ]}
          onAccessibilityAction={(event) => {
            const name = event.nativeEvent.actionName;
            if (name === 'delete' || name === 'lock' || name === 'move') actions[name]();
          }}
          onPress={onOpen}
          onLongPress={() => {
            tick();
            onMenu();
          }}
          style={styles.card}>
          <View style={styles.edge} />
          <View style={styles.head}>
            {locked && (
              <LockSimpleIcon testID="note-lock-icon" size={size.iconSmall} color={color.yellow} weight="fill" />
            )}
            <AppText variant="strong" numberOfLines={2} style={styles.shrink}>
              {title}
            </AppText>
          </View>
          {preview !== '' && (
            <AppText variant="label" tone="text2" numberOfLines={2}>
              {preview}
            </AppText>
          )}
          {!locked && (
            <View style={styles.foot}>
              {folder !== '' && (
                <View>
                  <Badge testID={`note-folder-tag-${note.id}`} label={shortName(folder)} />
                </View>
              )}
              <AppText variant="caption" tone="text2">
                {updated}
              </AppText>
              {reminder !== null && (
                <View testID={`note-bell-${note.id}`}>
                  <BellIcon size={size.iconSmall} color={color.yellow} />
                </View>
              )}
            </View>
          )}
        </Press>
      </ReanimatedSwipeable>
    </View>
  );
}

/**
 * What the swipe uncovers. Screen readers use the card's own "Delete" action instead.
 * A plain function, lower case: the swipeable calls it, so it must not be compiled as a component.
 */
function deletePanel() {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.panel}>
      <TrashIcon size={size.icon} color={color.text} />
      <AppText variant="label">Delete</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: space.xl, marginBottom: space.md },
  card: {
    minHeight: size.touch,
    gap: space.xs,
    padding: space.lg,
    paddingLeft: space.xl,
    borderRadius: radius.card,
    borderWidth: stroke.divider,
    borderColor: tint.notes.border,
    backgroundColor: tint.notes.fill,
  },
  edge: {
    position: 'absolute',
    left: space.sm,
    top: space.lg,
    bottom: space.lg,
    width: size.cardEdge,
    borderRadius: radius.pill,
    backgroundColor: semantic.notes,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  shrink: { flexShrink: 1 },
  // Wraps rather than overlapping when the text is large.
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, paddingTop: space.xs },
  panel: {
    width: size.swipeAction,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    borderRadius: radius.card,
    backgroundColor: color.raised,
  },
});
