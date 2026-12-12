import { uuid } from 'expo';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { failureText } from '@/lib/errors';
import { space } from '@/theme/theme';

import { MAX_WATER_ML, parseWaterMl } from './logic';
import { useAddWater } from './queries';

/** Any amount of water, typed. Closes once it is saved. */
export function CustomWater({ onClose }: { onClose: () => void }) {
  const add = useAddWater();
  // One id for the whole visit, so that trying again after a failure cannot add a second glass.
  const [id] = useState(() => uuid.v4());
  const [text, setText] = useState('');
  // Set before React re-renders, so a second tap is ignored.
  const saving = useRef(false);

  const ml = parseWaterMl(text);
  const canAdd = ml !== null && !add.isPending;

  const submit = () => {
    if (!canAdd || saving.current) return;
    saving.current = true;
    add.mutate(
      { id, ml },
      {
        onSuccess: onClose,
        onError: () => {
          saving.current = false;
        },
      },
    );
  };

  return (
    <View style={styles.box}>
      <View style={styles.field}>
        <Input
          testID="water-custom-ml"
          accessibilityLabel="Water in ml"
          variant="amount"
          value={text}
          onChangeText={setText}
          editable={!add.isPending}
          keyboardType="number-pad"
          maxLength={6}
          autoFocus
          placeholder="Kitna paani? (ml)"
          onSubmitEditing={submit}
        />
      </View>
      {ml === null && text !== '' && <Banner>{`Paani 1 se ${MAX_WATER_ML} ml ke beech likho.`}</Banner>}
      {add.isError && (
        <Banner testID="water-custom-error">
          {failureText(
            add.error,
            'Paani save nahi hua.',
            'Paani save nahi hua. Internet check karke dobara dabao.',
          )}
        </Banner>
      )}
      <View style={styles.buttons}>
        <Button
          testID="water-custom-add"
          variant="ghost"
          label={add.isPending ? 'Saving…' : 'Add'}
          disabled={!canAdd}
          busy={add.isPending}
          onPress={submit}
          style={styles.fill}
        />
        <Button
          testID="water-custom-cancel"
          variant="ghost"
          label="Cancel"
          disabled={add.isPending}
          onPress={onClose}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  box: { gap: space.sm, paddingTop: space.sm },
  field: { paddingHorizontal: space.xl },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xl },
});
