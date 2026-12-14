/** The accounts and what each holds now, with the total first. Every figure can be hidden. */
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { BigNumber } from '@/components/ui/BigNumber';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PlusIcon } from '@/components/ui/icons';
import { Panel } from '@/components/ui/Panel';
import { Row } from '@/components/ui/Row';
import { Skeleton } from '@/components/ui/Skeleton';
import { TileEnter } from '@/features/home/TileEnter';
import type { Transaction } from '@/features/money/logic';
import { failureText } from '@/lib/errors';
import { useAmounts } from '@/lib/privacy';
import { space } from '@/theme/theme';

import { balances, KIND_LABELS, type Account } from './logic';
import { useAccounts } from './queries';

type Props = {
  /** undefined while the entries are not known: no balance can be worked out without them. */
  rows: Transaction[] | undefined;
  /** The entries could not be read. */
  rowsFailed: boolean;
  onRetryRows: () => void;
  /** null for a new one. */
  onEdit: (account: Account | null) => void;
};

export function AccountsTab({ rows, rowsFailed, onRetryRows, onEdit }: Props) {
  const money = useAmounts();
  const list = useAccounts();

  if (!list.data || !rows) {
    const failed = (!list.data && list.isError) || (!rows && rowsFailed);
    if (!failed) return <Skeleton testID="accounts-loading" />;
    return (
      <EmptyState
        mascot="sleepy"
        title="Accounts load nahi hue."
        message={list.error ? failureText(list.error, 'Phir try karo.', 'Net nahi hai.') : undefined}
        action={
          <Button
            testID="accounts-retry"
            variant="ghost"
            label="Phir try karo"
            onPress={() => {
              void list.refetch();
              onRetryRows();
            }}
          />
        }
      />
    );
  }

  const { list: held, total } = balances(list.data, rows);
  return (
    <View style={styles.box}>
      <TileEnter index={0} style={styles.pad}>
        <Panel tone="green" testID="balances-card">
          <AppText variant="label" tone="text2">
            Total balance
          </AppText>
          <BigNumber value={total} format={money.show} say={money.say} tone="green" />
          <AppText variant="caption" tone="text2">
            Shuruaati rakam + income − kharch. Bank se koi link nahi.
          </AppText>
        </Panel>
      </TileEnter>

      <View>
        {held.map(({ account, balance }) => (
          <Row
            key={account.id}
            testID={`account-${account.name}`}
            accessibilityLabel={`${account.name}, ${KIND_LABELS[account.kind]}, balance ${money.say(balance)}. Badalne ke liye dabao`}
            onPress={() => onEdit(account)}>
            <View style={styles.fill}>
              <AppText variant="strong">{account.name}</AppText>
              <AppText variant="caption" tone="text2">
                {KIND_LABELS[account.kind]}
              </AppText>
              {account.is_default && <Badge label="Default" />}
            </View>
            <AppText testID={`balance-${account.name}`} variant="amount">
              {money.show(balance)}
            </AppText>
          </Row>
        ))}
      </View>

      <View style={styles.pad}>
        <Button testID="account-new" icon={PlusIcon} label="Naya account" onPress={() => onEdit(null)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingTop: space.lg, gap: space.md },
  pad: { paddingHorizontal: space.xl },
  fill: { flex: 1 },
});
