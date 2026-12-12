import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { AiError, callAi } from '@/lib/ai';
import { todayIST } from '@/lib/dates';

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
  const [message, setMessage] = useState<string | null>(null);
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
      if (result.entries.length === 0) setMessage(NOTHING_FOUND);
      else onParsed(result.entries, result.skipped);
    } catch (error) {
      if (mounted.current) setMessage(error instanceof AiError ? error.message : UNEXPECTED);
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <View className="px-4 pb-3">
      <TextInput
        testID="money-text"
        accessibilityLabel="Describe your spending or income"
        value={text}
        onChangeText={onChangeText}
        editable={!busy}
        multiline
        maxLength={2000}
        placeholder="aaj 120 chai, 450 auto, 2000 Zomato"
        placeholderTextColor="#94a3b8"
        className="mb-2 max-h-28 rounded-lg border border-slate-300 px-3 py-3 text-base text-slate-900"
      />
      {message && (
        <Text testID="money-message" className="mb-2 text-amber-800">
          {message}
        </Text>
      )}
      <View className="flex-row gap-2">
        <Pressable
          testID="money-parse"
          accessibilityRole="button"
          accessibilityState={{ disabled: !canParse, busy }}
          disabled={!canParse}
          onPress={() => void parse()}
          className={`flex-1 flex-row items-center justify-center rounded-lg bg-blue-600 py-3 ${
            canParse ? '' : 'opacity-50'
          }`}>
          {busy && <ActivityIndicator color="#ffffff" className="mr-2" />}
          <Text className="text-base font-semibold text-white">{busy ? 'Reading…' : 'Add'}</Text>
        </Pressable>
        <Pressable
          testID="money-manual"
          accessibilityRole="button"
          onPress={onManual}
          className="items-center justify-center rounded-lg border border-blue-600 px-4 py-3">
          <Text className="font-semibold text-blue-600">Add by hand</Text>
        </Pressable>
      </View>
    </View>
  );
}
