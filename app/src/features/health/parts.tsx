/** Pieces the Health screens share: the scrolling page, a logged entry and its delete question. */
import type { PropsWithChildren, ReactElement } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet, View, type RefreshControlProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { IconButton } from '@/components/ui/IconButton';
import { TrashIcon } from '@/components/ui/icons';
import { Row } from '@/components/ui/Row';
import { Screen } from '@/components/ui/Screen';
import { failureText } from '@/lib/errors';
import { DISCLAIMER } from '@/lib/nutrition';
import { space } from '@/theme/theme';

import type { Entry } from './EditEntry';
import { istTime } from './logic';

type PageProps = PropsWithChildren<{
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Drawn over the page, which stays mounted: an editor. */
  over?: ReactElement | null;
}>;

/** A scrolling Health page under the navigation header. */
export function Page({ children, refreshControl, over }: PageProps) {
  const insets = useSafeAreaInsets();
  return (
    <Screen topInset={false}>
      {/* Hidden while something is edited, not removed: what was typed here stays. */}
      <KeyboardAvoidingView behavior="padding" style={[styles.fill, over ? styles.hidden : null]}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.page, { paddingBottom: space.xl + insets.bottom }]}
          refreshControl={refreshControl}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
      {over}
    </Screen>
  );
}

export function Disclaimer() {
  return (
    <AppText testID="health-disclaimer" variant="caption" tone="text2" style={styles.inset}>
      {DISCLAIMER}
    </AppText>
  );
}

export const confirmDelete = (entry: Entry, onDelete: () => void) =>
  Alert.alert(
    'Delete entry?',
    entry.type === 'water' ? `${entry.ml} ml paani` : entry.description.slice(0, 100),
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onDelete },
    ],
  );

export function DeleteFailed({ error }: { error: unknown }) {
  return (
    <Banner>{failureText(error, 'Delete nahi hua.', 'Delete nahi hua. Internet check karo.')}</Banner>
  );
}

type EntryRowProps = { entry: Entry; onEdit: () => void; onDelete: () => void };

export function EntryRow({ entry, onEdit, onDelete }: EntryRowProps) {
  const water = entry.type === 'water';
  const name = water ? `${entry.ml} ml paani` : entry.description;
  const time = istTime(entry.logged_at);

  return (
    <Row
      testID={`edit-${entry.id}`}
      onPress={onEdit}
      trailing={
        <IconButton
          testID={`delete-${entry.id}`}
          icon={TrashIcon}
          label={`Delete ${name.slice(0, 100)}`}
          onPress={onDelete}
        />
      }>
      <View testID={`entry-${entry.id}`} style={styles.fill}>
        <AppText variant="strong" numberOfLines={2}>
          {name}
        </AppText>
        <AppText variant="caption" tone="text2">
          {!water && entry.estimated ? `Estimate · ${time}` : time}
        </AppText>
      </View>
      {!water && (
        <AppText variant="amount" tone="green">
          {`${entry.calories} kcal`}
        </AppText>
      )}
    </Row>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
  page: { gap: space.lg, paddingTop: space.md },
  inset: { paddingHorizontal: space.xl },
});
