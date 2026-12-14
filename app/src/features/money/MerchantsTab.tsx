/** The places the month's money went, by description. Tapping one lists its entries. */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import { Row } from '@/components/ui/Row';
import { useAmounts } from '@/lib/privacy';
import { space } from '@/theme/theme';

import { topMerchants } from './insights';
import type { Transaction } from './logic';

type Props = {
  rows: Transaction[];
  month: string;
  /** The key of the one that is open. */
  open: string | null;
  onOpen: (key: string | null) => void;
  renderEntry: (row: Transaction) => ReactNode;
};

export function MerchantsTab({ rows, month, open, onOpen, renderEntry }: Props) {
  const money = useAmounts();
  const merchants = topMerchants(rows, month);

  if (merchants.length === 0) {
    return (
      <EmptyState
        mascot="happy"
        title="Is mahine koi naam wala kharch nahi."
        message="Entry ke note mein dukaan ya app ka naam likho, yahan jud jayega."
      />
    );
  }

  return (
    <View style={styles.box}>
      {merchants.map((merchant) => {
        const expanded = open === merchant.key;
        const times = `${merchant.count} ${merchant.count === 1 ? 'entry' : 'entries'}`;
        return (
          <View key={merchant.key}>
            <Row
              testID={`merchant-${merchant.key}`}
              accessibilityLabel={`${merchant.name}, ${times}, ${money.say(merchant.total)}`}
              accessibilityState={{ expanded }}
              onPress={() => onOpen(expanded ? null : merchant.key)}>
              <View style={styles.fill}>
                <AppText variant="strong">{merchant.name}</AppText>
                <AppText variant="caption" tone="text2">
                  {expanded ? `${times} · band karne ke liye dabao` : times}
                </AppText>
              </View>
              <AppText testID={`merchant-total-${merchant.key}`} variant="amount" tone="pink">
                {money.show(merchant.total)}
              </AppText>
            </Row>
            {expanded && <View style={styles.entries}>{merchant.rows.map(renderEntry)}</View>}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingTop: space.lg },
  fill: { flex: 1 },
  entries: { paddingLeft: space.lg },
});
