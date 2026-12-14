/** Recently Deleted: notes and tasks, kept for 30 days. Over everything, from Notes and Tasks. */
import { useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionSheet } from '@/components/ui/ActionSheet';
import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import {
  ArrowCounterClockwiseIcon,
  DotsThreeVerticalIcon,
  LockSimpleIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { Row } from '@/components/ui/Row';
import { Skeleton } from '@/components/ui/Skeleton';
import { unlock, UNLOCK_PROBLEM, type Unlock } from '@/features/notes/lock';
import { noteName } from '@/features/notes/logic';
import { failureText } from '@/lib/errors';
import { color, size, space, stroke } from '@/theme/theme';

import { daysLeft } from './logic';
import { useDeleted, useDeleteForever, useRestore, type Trashed } from './queries';

export function TrashScreen({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const notes = useDeleted('note');
  const tasks = useDeleted('task');
  const restore = useRestore();
  const forever = useDeleteForever();
  const [lockProblem, setLockProblem] = useState<Exclude<Unlock, 'ok'> | null>(null);
  // The row whose "⋮" is open.
  const [menu, setMenu] = useState<Trashed | null>(null);

  const remove = async (item: Trashed) => {
    setLockProblem(null);
    if (item.locked) {
      const result = await unlock('Locked note hamesha ke liye hatao');
      if (result !== 'ok') return setLockProblem(result);
    }
    Alert.alert('Hamesha ke liye delete?', `${noteName(item)}\nPhir wapas nahi aayega.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete forever', style: 'destructive', onPress: () => forever.mutate(item) },
    ]);
  };

  const section = (title: string, query: typeof notes, testID: string) => (
    <View testID={testID}>
      <AppText variant="heading" accessibilityRole="header" style={styles.heading}>
        {title}
      </AppText>
      {!query.data ? (
        query.isError ? (
          <View style={styles.heading}>
            <AppText variant="label">
              {failureText(query.error, 'Load nahi hua.', 'Net nahi hai. Load nahi hua.')}
            </AppText>
            <Button
              testID={`${testID}-retry`}
              variant="ghost"
              label="Phir try karo"
              onPress={() => void query.refetch()}
            />
          </View>
        ) : (
          <Skeleton testID={`${testID}-loading`} />
        )
      ) : query.data.length === 0 ? (
        <AppText variant="label" tone="text2" style={styles.heading}>
          Yahan kuch nahi.
        </AppText>
      ) : (
        query.data.map((item) => {
          const name = noteName(item);
          const left = daysLeft(item.deleted_at, Date.now());
          return (
            <Row
              key={item.id}
              trailing={
                <View style={styles.actions}>
                  <IconButton
                    testID={`restore-${item.id}`}
                    icon={ArrowCounterClockwiseIcon}
                    label={`Restore ${name}`}
                    onPress={() => restore.mutate(item)}
                  />
                  {/* Deleting for good is behind the "⋮", clear of the way back. */}
                  <IconButton
                    testID={`more-${item.id}`}
                    icon={DotsThreeVerticalIcon}
                    label={`More options ${name}`}
                    onPress={() => setMenu(item)}
                  />
                </View>
              }>
              <View style={styles.fill}>
                <View style={styles.line}>
                  {item.locked && <LockSimpleIcon size={size.iconSmall} color={color.yellow} weight="fill" />}
                  <AppText variant="strong" numberOfLines={2} style={styles.shrink}>
                    {name}
                  </AppText>
                </View>
                <AppText variant="caption" tone="text2">
                  {left === 0 ? 'Aaj hat jayega' : `${left} din mein hat jayega`}
                </AppText>
              </View>
            </Row>
          );
        })
      )}
    </View>
  );

  const empty = notes.data?.length === 0 && tasks.data?.length === 0;
  const failed = restore.error ?? forever.error;

  return (
    <Modal
      testID="trash-screen"
      visible
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <View style={[styles.sheet, { paddingTop: insets.top }]}>
        <View style={styles.bar}>
          <Button testID="trash-close" variant="ghost" label="Back" onPress={onClose} />
          <AppText variant="heading" accessibilityRole="header" style={styles.title}>
            Recently Deleted
          </AppText>
        </View>
        {failed && (
          <Banner>{failureText(failed, 'Nahi hua.', 'Nahi hua. Internet check karo.')}</Banner>
        )}
        {lockProblem && <Banner tone="warning">{UNLOCK_PROBLEM[lockProblem]}</Banner>}
        <ScrollView contentContainerStyle={{ paddingBottom: space.xl + insets.bottom }}>
          {empty ? (
            <EmptyState mascot="happy" title="Kuch delete nahi hua." message="Delete kiya hua 30 din yahan rehta hai." />
          ) : (
            <>
              {section('Notes', notes, 'trash-notes')}
              {section('Kaam', tasks, 'trash-tasks')}
            </>
          )}
        </ScrollView>
      </View>
      {menu && (
        <ActionSheet
          testID="trash-menu-sheet"
          title={noteName(menu)}
          onClose={() => setMenu(null)}
          sections={[
            {
              actions: [
                {
                  key: 'trash-restore',
                  label: 'Wapas lao',
                  icon: ArrowCounterClockwiseIcon,
                  onPress: () => restore.mutate(menu),
                },
                {
                  key: `forever-${menu.id}`,
                  label: 'Delete forever',
                  icon: TrashIcon,
                  onPress: () => void remove(menu),
                },
              ],
            },
          ]}
        />
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.base },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.border,
  },
  title: { flex: 1 },
  heading: { paddingHorizontal: space.xl, paddingTop: space.md, gap: space.sm },
  actions: { flexDirection: 'row' },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
