/**
 * "Share to Doraemon": text or a link shared from any app (with Doraemon closed or open) shows
 * "Soch raha hoon...", then its suggestion card. Only text and links; images are not taken.
 * The shared text goes to the AI once and stays only in the phone's memory.
 */
import { useQueryClient } from '@tanstack/react-query';
import { uuid } from 'expo';
import { ShareIntentModule, useShareIntent } from 'expo-share-intent';
import { useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Mascot } from '@/components/ui/Mascot';
import { useUpcomingEvents } from '@/features/google/calendar';
import { problemText } from '@/features/daily/parts';
import { findSuggestion, makeSuggestions, saveSuggestion, SUGGESTIONS_KEY } from '@/features/suggestions/queries';
import { keepSharedText } from '@/features/suggestions/sharedText';
import { SuggestionSheet } from '@/features/suggestions/SuggestionSheet';
import type { Suggestion } from '@/features/suggestions/validators';
import { useToday } from '@/lib/useToday';
import { color, opacity, radius, size, space } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { plainShareCard, sharedItem, type Shared } from './logic';

type Step =
  | { kind: 'idle' }
  | { kind: 'thinking' }
  | { kind: 'card'; suggestion: Suggestion }
  | { kind: 'failed'; message: string }
  | { kind: 'unsupported' };

/** Turns one share into a stored card: the one already there, the AI's, or a plain one. */
export async function cardForShare(shared: Shared, today: string): Promise<Suggestion> {
  keepSharedText(shared.item.ref, shared.text);
  const existing = await findSuggestion('share', shared.item.ref);
  if (existing) return existing;
  await makeSuggestions([shared.item], today);
  const made = await findSuggestion('share', shared.item.ref);
  if (made) return made;
  const plain = plainShareCard(shared, uuid.v4());
  await saveSuggestion(plain);
  return (await findSuggestion('share', shared.item.ref)) ?? plain;
}

export function ShareSync() {
  // Expo Go has no native part: then sharing is simply off.
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent({
    resetOnBackground: false,
    disabled: !ShareIntentModule,
  });
  const today = useToday();
  const client = useQueryClient();
  const calendar = useUpcomingEvents(today);
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const pending = useRef<Shared | null>(null);

  const run = async (shared: Shared) => {
    setStep({ kind: 'thinking' });
    try {
      const suggestion = await cardForShare(shared, today);
      void client.invalidateQueries({ queryKey: SUGGESTIONS_KEY });
      setStep({ kind: 'card', suggestion });
    } catch (error) {
      setStep({ kind: 'failed', message: problemText(error, 'Card nahi ban paaya.') });
    }
  };

  useEffect(() => {
    if (!hasShareIntent) return;
    const shared = sharedItem(shareIntent.text, shareIntent.webUrl);
    // Taken once: the native side forgets it, so it does not come back on the next open.
    resetShareIntent();
    pending.current = shared;
    if (!shared) setStep({ kind: 'unsupported' });
    else void run(shared);
  }, [hasShareIntent]);

  const close = () => {
    pending.current = null;
    setStep({ kind: 'idle' });
  };

  if (step.kind === 'idle') return null;
  if (step.kind === 'card') {
    return <SuggestionSheet suggestion={step.suggestion} events={calendar.events} onClose={close} />;
  }
  return <ShareWait step={step} onRetry={() => pending.current && void run(pending.current)} onClose={close} />;
}

function ShareWait({ step, onRetry, onClose }: { step: Exclude<Step, { kind: 'idle' | 'card' }>; onRetry: () => void; onClose: () => void }) {
  const moving = useMotion();
  return (
    <Modal testID="share-wait" visible transparent statusBarTranslucent animationType={moving ? 'fade' : 'none'} onRequestClose={onClose}>
      <View style={styles.fill}>
        <View style={styles.dim} />
        <View style={styles.box} accessibilityLiveRegion="polite">
          {step.kind === 'thinking' ? (
            <>
              <Mascot mood="thinking" size={size.mascotSmall} />
              <AppText variant="heading">Soch raha hoon...</AppText>
              <AppText tone="text2" style={styles.center}>
                Share kiya hua dekh kar card bana raha hoon.
              </AppText>
            </>
          ) : step.kind === 'failed' ? (
            <>
              <Mascot mood="sleepy" size={size.mascotSmall} />
              <AppText testID="share-failed" style={styles.center}>
                {step.message}
              </AppText>
              <Button testID="share-retry" variant="ghost" label="Dobara try karo" onPress={onRetry} />
              <Button testID="share-close" variant="ghost" label="Band karo" onPress={onClose} />
            </>
          ) : (
            <>
              <Mascot mood="sleepy" size={size.mascotSmall} />
              <AppText testID="share-unsupported" style={styles.center}>
                Abhi sirf text aur link share ho sakte hain.
              </AppText>
              <Button testID="share-close" variant="ghost" label="Band karo" onPress={onClose} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'center', padding: space.xl },
  dim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: color.base, opacity: opacity.scrim },
  box: {
    alignItems: 'center',
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.card,
    backgroundColor: color.surface,
  },
  center: { textAlign: 'center' },
});
