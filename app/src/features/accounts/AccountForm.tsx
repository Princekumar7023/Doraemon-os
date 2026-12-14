import { uuid } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { failureText } from '@/lib/errors';
import { space } from '@/theme/theme';

import {
  ACCOUNT_KINDS,
  KIND_LABELS,
  NAME_MAX,
  parseOpening,
  type Account,
  type AccountKind,
} from './logic';
import { useRemoveAccount, useSaveAccount } from './queries';

type Props = {
  /** null for a new one. */
  account: Account | null;
  onClose: () => void;
};

export function AccountForm({ account, onClose }: Props) {
  const save = useSaveAccount();
  const remove = useRemoveAccount();
  const [id] = useState(() => account?.id ?? uuid.v4());
  const [name, setName] = useState(account?.name ?? '');
  const [kind, setKind] = useState<AccountKind>(account?.kind ?? 'bank');
  const [opening, setOpening] = useState(account ? String(account.opening_balance) : '');
  const saving = useRef(false);

  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        onClose();
        return true;
      });
      return () => listener.remove();
    }, [onClose]),
  );

  const amount = parseOpening(opening);
  const busy = save.isPending || remove.isPending;
  const canSave = name.trim() !== '' && amount !== null && !busy;

  const submit = () => {
    if (!canSave || amount === null || saving.current) return;
    saving.current = true;
    save.mutate(
      { id, name: name.trim(), kind, opening_balance: amount },
      {
        onSuccess: onClose,
        onError: () => {
          saving.current = false;
        },
      },
    );
  };

  const confirmRemove = () =>
    Alert.alert(
      'Account hatayein?',
      'Iski entries default account mein gini jayengi. Iski shuruaati rakam total se hat jayegi.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Hatao', style: 'destructive', onPress: () => remove.mutate(id, { onSuccess: onClose }) },
      ],
    );

  const taken = (save.error as { code?: string } | null)?.code === '23505';

  return (
    <Screen title={account ? 'Account badlo' : 'Naya account'}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Input
          testID="account-name"
          accessibilityLabel="Account ka naam"
          value={name}
          onChangeText={setName}
          maxLength={NAME_MAX}
          autoFocus={!account}
          placeholder="Naam, jaise SBI"
        />
        <View style={styles.line} accessibilityRole="radiogroup">
          {ACCOUNT_KINDS.map((one) => (
            <Chip
              key={one}
              testID={`account-kind-${one}`}
              accessibilityRole="radio"
              label={KIND_LABELS[one]}
              selected={kind === one}
              onPress={() => setKind(one)}
            />
          ))}
        </View>
        <AppText variant="label" tone="text2">
          Shuruaati rakam (₹)
        </AppText>
        <Input
          testID="account-opening"
          accessibilityLabel="Shuruaati rakam rupaye mein"
          variant="amount"
          value={opening}
          onChangeText={setOpening}
          keyboardType="numeric"
          maxLength={16}
          placeholder="0"
        />
        {amount === null && <Banner>Sahi rakam likho, jaise 5000 ya -500.</Banner>}
        {save.isError && (
          <Banner testID="account-error">
            {taken
              ? 'Is naam ka account pehle se hai.'
              : failureText(save.error, 'Save nahi hua.', 'Save nahi hua. Internet check karo.')}
          </Banner>
        )}
        {remove.isError && (
          <Banner>{failureText(remove.error, 'Hata nahi paye.', 'Hata nahi paye. Internet check karo.')}</Banner>
        )}
        <Button
          testID="account-save"
          label={save.isPending ? 'Saving…' : 'Save'}
          busy={save.isPending}
          disabled={!canSave}
          onPress={submit}
        />
        <Button testID="account-cancel" variant="ghost" label="Cancel" onPress={onClose} />
        {account && !account.is_default && (
          <Button testID="account-remove" variant="ghost" label="Account hatao" disabled={busy} onPress={confirmRemove} />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.md },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
