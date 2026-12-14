/** One entry in a list: tap to change it, or delete it. A split one stays one line. */
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { IconButton } from '@/components/ui/IconButton';
import { TrashIcon } from '@/components/ui/icons';
import { Row } from '@/components/ui/Row';
import { useAmounts } from '@/lib/privacy';
import { space } from '@/theme/theme';

import type { Transaction } from './logic';

type Props = { row: Transaction; onEdit: () => void; onDelete: () => void };

export function EntryRow({ row, onEdit, onDelete }: Props) {
  const money = useAmounts();
  const income = row.kind === 'income';
  const amount = `${income ? '+' : '-'}${money.show(row.amount)}`;
  const split = row.splits?.length ? row.splits : null;
  const about = [
    split ? [...new Set(split.map((part) => part.category))].join(' + ') : row.category,
    ...(row.tags ?? []).map((tag) => `#${tag}`),
  ].join(' · ');

  return (
    <Row
      testID={`edit-${row.id}`}
      onPress={onEdit}
      trailing={
        <IconButton
          testID={`delete-${row.id}`}
          icon={TrashIcon}
          label={`Delete ${row.note || row.category}`}
          onPress={onDelete}
        />
      }>
      <View style={styles.fill}>
        <AppText variant="strong">{row.note || row.category}</AppText>
        <AppText variant="caption" tone="text2">
          {about}
        </AppText>
        {split && <Badge testID={`split-badge-${row.id}`} label="Split" />}
      </View>
      <AppText variant="amount" tone={income ? 'green' : 'pink'} accessibilityLabel={money.spoken(amount)}>
        {amount}
      </AppText>
    </Row>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, gap: space.xs },
});
