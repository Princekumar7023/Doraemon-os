import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Banner, type BannerTone } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { AiError, AiOfflineError, callAi } from '@/lib/ai';
import { todayIST } from '@/lib/dates';
import { size, space } from '@/theme/theme';

import { validateParsedEntries, type ParsedEntry } from './validators';

const NOTHING_FOUND = 'Koi entry samajh nahi aayi. Amount ke saath likho, ya haath se add karo.';
const UNEXPECTED = 'Kuch galat ho gaya. Phir try karo, ya haath se add karo.';

type Props = {
  text: string;
  onChangeText: (text: string) => void;
  /** Only proposals: nothing has been saved. `skipped` counts the ones that were unusable. */
  onParsed: (entries: ParsedEntry[], skipped: number) => void;
  onManual: () => void;
};

export function AddByText({ text, onChangeText, onParsed, onManual }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: BannerTone } | null>(null);
  const running = useRef(false);
  const mounted = useRef(true);

  // A late answer must not replace whatever Prince is doing by then.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const canParse = text.trim() !== '' && !busy;

  const parse = async () => {
    const input = text.trim();
    if (!input || running.current) return;
    running.current = true;
    setBusy(true);
    setMessage(null);
    const today = todayIST();
    try {
      const result = await callAi('parse_expenses', { text: input, today }, (raw) => {
        const list = (raw as { entries?: unknown } | null)?.entries;
        if (!Array.isArray(list)) throw new Error('no entries list');
        const entries = validateParsedEntries(list, today);
        return { entries, skipped: list.length - entries.length };
      });
      if (!mounted.current) return;
      if (result.entries.length === 0) setMessage({ text: NOTHING_FOUND, tone: 'warning' });
      else onParsed(result.entries, result.skipped);
    } catch (error) {
      if (mounted.current) {
        setMessage({
          text: error instanceof AiError ? error.message : UNEXPECTED,
          tone: error instanceof AiOfflineError ? 'offline' : 'warning',
        });
      }
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <View style={styles.box}>
      <View style={styles.field}>
        <Input
          testID="money-text"
          accessibilityLabel="Describe your spending or income"
          value={text}
          onChangeText={onChangeText}
          editable={!busy}
          multiline
          maxLength={2000}
          placeholder="aaj 120 chai, 450 auto, 2000 Zomato"
          style={styles.input}
        />
      </View>
      {message && (
        <Banner testID="money-message" tone={message.tone}>
          {message.text}
        </Banner>
      )}
      <View style={styles.buttons}>
        <Button
          testID="money-parse"
          label={busy ? 'Reading…' : 'Add'}
          disabled={!canParse}
          busy={busy}
          onPress={() => void parse()}
          style={styles.fill}
        />
        <Button testID="money-manual" variant="ghost" label="Add by hand" onPress={onManual} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  field: { paddingHorizontal: space.xl },
  input: { maxHeight: size.multilineMax },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xl },
  fill: { flex: 1 },
});
