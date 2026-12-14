/**
 * One suggestion as a bottom sheet in the Home look: title, why, when it was noticed, the steps, the
 * facts with their sources, where it came from, and the trash and "Task banao" buttons. "Task banao"
 * opens the usual task preview; only its Confirm saves, and then the card is done.
 */
import { uuid } from 'expo';
import { useState, type ReactNode } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import {
  ArrowRightIcon,
  ArrowSquareOutIcon,
  CircleDashedIcon,
  TrashIcon,
  WarningCircleIcon,
} from '@/components/ui/icons';
import { Press } from '@/components/ui/Press';
import { ActionPreview, type ProposalStatus } from '@/features/assistant/ActionPreview';
import { failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, opacity, radius, size, space, stroke } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { clashes, eventWhen, noticedText, taskFrom, type CalendarEvent } from './logic';
import { SOURCE_LOOK, SourceTile } from './parts';
import { useSetSuggestionStatus } from './queries';
import { sharedTextOf } from './sharedText';
import type { Suggestion } from './validators';

type Props = {
  suggestion: Suggestion;
  /** The next 14 days of Calendar, or null when Calendar is not connected. */
  events: CalendarEvent[] | null;
  onClose: () => void;
};

export function SuggestionSheet({ suggestion, events, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const moving = useMotion();
  const today = useToday();
  const status = useSetSuggestionStatus();
  // Made once, so the preview's upsert cannot save the task twice.
  const [proposal, setProposal] = useState<{ id: string; action: ReturnType<typeof taskFrom> } | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clashing = events ? clashes(suggestion, events) : [];

  const dismiss = () => {
    setError(null);
    status.mutate(
      { id: suggestion.id, status: 'dismissed' },
      {
        onSuccess: onClose,
        onError: (failure) =>
          setError(failureText(failure, 'Hata nahi paaye. Phir try karo.', 'Internet nahi hai. Phir try karo.')),
      },
    );
  };

  const onPreview = (_id: string, next: ProposalStatus) => {
    if (next === 'saved') {
      setSaved(true);
      // The task is saved; the card's own status is worth a try, never worth an error.
      status.mutate({ id: suggestion.id, status: 'done' });
    }
    if (next === 'cancelled') setProposal(null);
  };

  return (
    <Modal
      testID="suggestion-sheet"
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={moving ? 'slide' : 'none'}
      onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable
          testID="suggestion-scrim"
          accessibilityRole="button"
          accessibilityLabel="Band karo"
          onPress={onClose}
          style={styles.scrim}>
          <View style={styles.dim} />
        </Pressable>
        <View style={[styles.panel, { paddingBottom: space.md + insets.bottom }]}>
          <View style={styles.handle} />
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <View style={styles.head}>
              <SourceTile kind={suggestion.source_kind} />
              <View style={styles.flex}>
                <AppText variant="heading" accessibilityRole="header">
                  {suggestion.title}
                </AppText>
                {suggestion.why ? <AppText tone="text2">{suggestion.why}</AppText> : null}
                <AppText variant="caption" tone="text2">
                  {noticedText(suggestion.noticed_at)} · AI ka sujhav
                </AppText>
              </View>
            </View>

            {clashing.length > 0 && (
              <View testID="suggestion-clash" style={styles.clash}>
                <View style={styles.line}>
                  <WarningCircleIcon size={size.icon} color={color.gold} />
                  <AppText variant="strong" style={styles.flex}>
                    {clashing.length === 1 ? '1 event clash karta hai' : `${clashing.length} events clash karte hain`}
                  </AppText>
                </View>
                {clashing.slice(0, 5).map((event) => (
                  <AppText key={event.id} variant="label" tone="text2">
                    {eventWhen(event, today)} · {event.title}
                  </AppText>
                ))}
              </View>
            )}

            {suggestion.steps.length > 0 && (
              <Section title="Suggested steps">
                {suggestion.steps.map((step, index) => (
                  <View key={index} style={styles.line}>
                    <CircleDashedIcon size={size.stepMark} color={color.text2} />
                    <AppText style={styles.flex}>{step}</AppText>
                  </View>
                ))}
              </Section>
            )}

            {suggestion.facts.length > 0 && (
              <Section title="Decisions and updates">
                {suggestion.facts.map((fact, index) => (
                  <View key={index} style={styles.line}>
                    <ArrowRightIcon size={size.stepMark} color={color.text2} />
                    <View style={styles.flex}>
                      <AppText>{fact.text}</AppText>
                      {fact.source ? (
                        <AppText variant="caption" tone="text2">
                          {fact.source}
                        </AppText>
                      ) : null}
                    </View>
                  </View>
                ))}
              </Section>
            )}

            <Section title="Resources">
              <ResourceRow suggestion={suggestion} />
            </Section>

            {proposal && (
              <ActionPreview proposal={proposal} today={today} glow onStatus={onPreview} />
            )}
            {error && <Banner flush>{error}</Banner>}
          </ScrollView>

          <View style={styles.bar}>
            {saved ? (
              <Button variant="ghost" testID="suggestion-close" label="Band karo" onPress={onClose} style={styles.flex} />
            ) : (
              <>
                <IconButton
                  testID="suggestion-dismiss"
                  icon={TrashIcon}
                  label="Suggestion hatao"
                  disabled={status.isPending}
                  onPress={dismiss}
                />
                {!proposal && (
                  <Button
                    testID="suggestion-task"
                    label="Task banao"
                    onPress={() => setProposal({ id: uuid.v4(), action: taskFrom(suggestion, today) })}
                    style={styles.flex}
                  />
                )}
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="label" tone="text2" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

/** Opens the mail in Gmail, the event in Calendar, or the shared link; a shared text is shown here. */
function ResourceRow({ suggestion }: { suggestion: Suggestion }) {
  const look = SOURCE_LOOK[suggestion.source_kind];
  const [broken, setBroken] = useState(false);
  const { url, label } = suggestion.resource;
  const shared = suggestion.source_kind === 'share' && !url ? sharedTextOf(suggestion.source_ref) : null;
  const title =
    suggestion.source_kind === 'mail' ? 'Gmail mein kholo' : suggestion.source_kind === 'calendar' ? 'Calendar mein kholo' : url ? 'Link kholo' : 'Share kiya hua text';

  if (!url) {
    return (
      <View testID="suggestion-resource" style={styles.resource}>
        <look.icon size={size.icon} color={color[look.tone]} />
        <View style={styles.flex}>
          <AppText variant="strong">{title}</AppText>
          <AppText variant="label" tone="text2">
            {shared ?? 'Text sirf phone par tha; woh save nahi hota.'}
          </AppText>
        </View>
      </View>
    );
  }
  return (
    <Press
      testID="suggestion-resource"
      accessibilityRole="link"
      accessibilityLabel={`${title}${label ? `: ${label}` : ''}`}
      onPress={() => Linking.openURL(url).catch(() => setBroken(true))}
      style={styles.resource}>
      <look.icon size={size.icon} color={color[look.tone]} />
      <View style={styles.flex}>
        <AppText variant="strong">{title}</AppText>
        {label ? (
          <AppText variant="label" tone="text2" numberOfLines={1}>
            {label}
          </AppText>
        ) : null}
        {broken && (
          <AppText variant="label" tone="gold">
            Khul nahi paaya.
          </AppText>
        )}
      </View>
      <ArrowSquareOutIcon size={size.iconSmall} color={color.text2} />
    </Press>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  dim: { flex: 1, backgroundColor: color.base, opacity: opacity.scrim },
  panel: {
    maxHeight: '90%',
    paddingTop: space.sm,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderWidth: stroke.divider,
    borderColor: color.border,
    backgroundColor: color.base,
  },
  handle: {
    alignSelf: 'center',
    width: space.xxl,
    height: space.xs,
    borderRadius: radius.pill,
    backgroundColor: color.border,
    marginBottom: space.sm,
  },
  body: { paddingHorizontal: space.xl, paddingBottom: space.md, gap: space.lg },
  head: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  clash: {
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.button,
    borderWidth: stroke.divider,
    borderColor: color.border,
    backgroundColor: color.raised,
  },
  section: { gap: space.sm },
  line: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', minHeight: size.icon },
  resource: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: size.touch,
    padding: space.md,
    borderRadius: radius.button,
    backgroundColor: color.surface,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    borderTopWidth: stroke.divider,
    borderTopColor: color.border,
  },
});
