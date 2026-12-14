/** The month's three biggest expenses, on one small card. */
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Panel } from '@/components/ui/Panel';
import { shortDay } from '@/features/home/logic';
import { TileEnter } from '@/features/home/TileEnter';
import { useAmounts } from '@/lib/privacy';
import { space } from '@/theme/theme';

import { topExpenses } from './insights';
import type { Transaction } from './logic';

export function TopExpenses({ rows, month }: { rows: Transaction[]; month: string }) {
  const money = useAmounts();
  const top = topExpenses(rows, month);
  if (top.length === 0) return null;

  return (
    <TileEnter index={0} style={styles.pad}>
      <Panel tone="pink" testID="top-expenses">
        <AppText variant="label" tone="text2" accessibilityRole="header">
          Mahine ke top 3 kharch
        </AppText>
        {top.map((row) => {
          const name = row.note || row.category;
          return (
            <View
              key={row.id}
              testID={`top-${row.id}`}
              accessible
              accessibilityLabel={`${name}, ${shortDay(row.occurred_on)}, ${money.say(row.amount)}`}
              style={styles.line}>
              <View style={styles.fill}>
                <AppText variant="strong" numberOfLines={2}>
                  {name}
                </AppText>
                <AppText variant="caption" tone="text2">
                  {`${shortDay(row.occurred_on)} · ${row.splits ? 'Split' : row.category}`}
                </AppText>
              </View>
              <AppText variant="amount" tone="pink">
                {money.show(row.amount)}
              </AppText>
            </View>
          );
        })}
      </Panel>
    </TileEnter>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: space.xl, paddingTop: space.lg },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, paddingTop: space.sm },
  fill: { flex: 1 },
});
