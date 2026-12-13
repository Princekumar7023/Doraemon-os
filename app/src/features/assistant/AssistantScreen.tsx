/**
 * The Assistant chat. The AI only proposes; each proposal is a card that
 * saves after Confirm. The chat lives on the phone for this session only and is never stored.
 */
import { uuid } from 'expo';
import { useRef, useState, type ComponentRef } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { withTiming, ZoomIn, ZoomOut, type EntryAnimationsValues } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Banner, type BannerTone } from '@/components/ui/Banner';
import { Glow } from '@/components/ui/Glow';
import { IconButton } from '@/components/ui/IconButton';
import { NotePencilIcon, PaperPlaneRightIcon } from '@/components/ui/icons';
import { Press } from '@/components/ui/Press';
import { useMealLogs, useWaterLogs } from '@/features/health/queries';
import { useTransactions } from '@/features/money/queries';
import { useTasks } from '@/features/tasks/queries';
import { AiError, AiOfflineError, callAi } from '@/lib/ai';
import { useAmounts } from '@/lib/privacy';
import { useToday } from '@/lib/useToday';
import { useTextStyle } from '@/theme/fonts';
import { color, glow as glowToken, maxFontScale, motion, radius, size, space, stroke } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { parseAssistantReply } from './actions';
import { ActionPreview, type Proposal, type ProposalStatus } from './ActionPreview';
import { newChatCommand, noteCommand, noteProposal } from './commands';
import { buildContext, chatInput, MESSAGE_MAX, type ChatTurn } from './context';
import { Orb, OrbMark, type OrbState } from './Orb';
import { mayGoToWeb, parseWebAnswer, webInput, type WebAnswer } from './web';
import { WebAnswerCard } from './WebAnswerCard';

/** Example sentences: a tap puts one in the box, it does not send it. */
export const SUGGESTIONS = ['200 ka chai', 'Kal 5 baje meeting', '500 ml paani', 'Note: doodh lana hai'];

const UNEXPECTED = 'Kuch galat ho gaya. Phir try karo.';
const DROP_OPEN = 'Khuli suggestions hat jayengi. Nayi chat shuru karein?';
const NOTE_REPLY = 'Note bana doon? Neeche Confirm dabao.';
const NOTE_EMPTY = 'Kya note karna hai? Aise likho: "Note: doodh lana hai".';
const NO_ANSWER = 'Iska jawab abhi mere paas nahi hai.';

type Item =
  | { kind: 'user'; id: string; text: string }
  | { kind: 'assistant'; id: string; text: string; proposals: Proposal[]; web?: WebAnswer };

type Problem = { text: string; tone: BannerTone };

const RISE = motion.chat.rise;
const RISE_MS = motion.chat.riseMs;

/** Messages arrive with a short fade and an 8px rise. */
function rise(_values: EntryAnimationsValues) {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ translateY: RISE }] },
    animations: {
      opacity: withTiming(1, { duration: RISE_MS }),
      transform: [{ translateY: withTiming(0, { duration: RISE_MS }) }],
    },
  };
}

/** What the model sees of the chat so far. */
function turns(items: Item[]): ChatTurn[] {
  return items.map((item) => {
    if (item.kind === 'user') return { role: 'user', content: item.text };
    // Web text is never handed back to the model: it must not be able to steer a later proposal.
    if (item.web) return { role: 'assistant', content: WEB_TURN[item.web.status] };
    return { role: 'assistant', content: item.text || '(sujhav diye)' };
  });
}

const WEB_TURN = {
  ok: '(web se jawab diya)',
  capped: '(bina web search jawab diya)',
  failed: '(web search fail hui)',
} as const;

/** The second step of a live question. A failure is an answer too: the card says what happened. */
async function searchWeb(message: string, today: string): Promise<WebAnswer> {
  try {
    return await callAi('web_search', webInput(message, today), parseWebAnswer);
  } catch (error) {
    const problem = error instanceof AiError ? error.message : UNEXPECTED;
    return { status: 'failed', answer: '', sources: [], problem };
  }
}

export function AssistantScreen() {
  const insets = useSafeAreaInsets();
  const moving = useMotion();
  const today = useToday();
  const money = useAmounts();
  const tasks = useTasks('all');
  const transactions = useTransactions();
  const water = useWaterLogs(today);
  const meals = useMealLogs(today);

  const [items, setItems] = useState<Item[]>([]);
  const [statuses, setStatuses] = useState<Record<string, ProposalStatus>>({});
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [pulseKey, setPulseKey] = useState(0);
  // Set before React re-renders, so a second tap on Send is ignored.
  const running = useRef(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const hasText = text.trim() !== '';
  const canSend = hasText && !busy;
  const orbState: OrbState = busy ? 'thinking' : problem ? 'dim' : 'idle';
  // Proposals neither saved nor cancelled.
  const open = items
    .flatMap((item) => (item.kind === 'assistant' ? item.proposals : []))
    .filter((proposal) => !['saved', 'cancelled'].includes(statuses[proposal.id] ?? 'open'));
  // At most one button glows: Send while something is typed, else the first open Confirm.
  const firstOpen = hasText ? null : open[0]?.id;
  const saving = Object.values(statuses).includes('saving');

  const send = async () => {
    const words = text.trim();
    if (!words || running.current) return;
    // Typed "new chat": the real Nayi chat, never a model's word that it happened.
    if (newChatCommand(words)) {
      setText('');
      return newChat();
    }
    const note = noteCommand(words);
    if (note) return proposeNote(words, note.body);
    running.current = true;
    const mine: Item = { kind: 'user', id: uuid.v4(), text: words };
    const history = [...turns(items), { role: 'user' as const, content: words }];
    setItems((current) => [...current, mine]);
    setText('');
    setBusy(true);
    setProblem(null);
    try {
      const context = buildContext({
        tasks: tasks.data ?? [],
        transactions: transactions.data ?? [],
        water: water.data ?? [],
        meals: meals.data ?? [],
        today,
      });
      const answer = await callAi('assistant', chatInput(history, context, today), (raw) =>
        parseAssistantReply(raw, today),
      );
      const proposals = answer.actions.map((action) => ({ id: uuid.v4(), action }));
      let web: WebAnswer | undefined;
      if (answer.live && mayGoToWeb(words)) {
        setSearching(true);
        web = await searchWeb(words, today);
      }
      const reply = web ? '' : answer.reply || (proposals.length ? '' : NO_ANSWER);
      setItems((current) => [...current, { kind: 'assistant', id: uuid.v4(), text: reply, proposals, web }]);
      if (proposals.length) setPulseKey((key) => key + 1);
    } catch (error) {
      // Nothing was answered: the message comes back into the box, so nothing typed is lost.
      setItems((current) => current.filter((item) => item.id !== mine.id));
      setText((current) => (current === '' ? words : current));
      setProblem({
        text: error instanceof AiError ? error.message : UNEXPECTED,
        tone: error instanceof AiOfflineError ? 'offline' : 'error',
      });
    } finally {
      running.current = false;
      setSearching(false);
      setBusy(false);
    }
  };

  /** "Note: ..." is kept as typed: no AI call, so it cannot come back as a task. */
  const proposeNote = (words: string, body: string) => {
    const action = noteProposal(body, today);
    const proposals = action ? [{ id: uuid.v4(), action }] : [];
    setItems((current) => [
      ...current,
      { kind: 'user', id: uuid.v4(), text: words },
      { kind: 'assistant', id: uuid.v4(), text: action ? NOTE_REPLY : NOTE_EMPTY, proposals },
    ]);
    setText('');
    setProblem(null);
    if (action) setPulseKey((key) => key + 1);
  };

  const onStatus = (id: string, status: ProposalStatus) =>
    setStatuses((current) => ({ ...current, [id]: status }));

  // Only the chat on screen is forgotten. Nothing is saved, changed or deleted here.
  const clear = () => {
    setItems([]);
    setStatuses({});
    setProblem(null);
    setPulseKey(0);
  };

  const newChat = () => {
    if (running.current) return;
    if (open.length === 0) return clear();
    Alert.alert('Nayi chat', DROP_OPEN, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Nayi chat', onPress: clear },
    ]);
  };

  const chatting = items.length > 0 || busy;

  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        {chatting && (
          <Animated.View
            testID="assistant-header"
            entering={moving ? ZoomIn.springify().stiffness(motion.spring.standard.stiffness).damping(motion.spring.standard.damping) : undefined}
            // Expo Go and development builds float a gear over the top right; a release APK does not.
            style={[styles.header, __DEV__ && styles.clearOfTools]}>
            <View style={styles.headerRow}>
              <Orb state={orbState} size={size.orbAvatar} pulseKey={pulseKey} />
              <AppText variant="heading" accessibilityRole="header" maxFontSizeMultiplier={maxFontScale.display} style={styles.flex}>
                Assistant
              </AppText>
              {/* Not while a reply or a save is on its way: its outcome must have somewhere to show. */}
              <IconButton testID="new-chat" icon={NotePencilIcon} label="Nayi chat" disabled={busy || saving} onPress={newChat} />
            </View>
            {/* Its own line, so it has the header's whole width to wrap in. */}
            <AppText variant="caption" tone="text2">
              Sirf sujhav. Confirm ke bina kuch save nahi hota.
            </AppText>
          </Animated.View>
        )}

        <ScrollView
          ref={scroll}
          style={styles.flex}
          contentContainerStyle={chatting ? styles.chat : styles.emptyBox}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: moving })}>
          {!chatting && (
            <Animated.View exiting={moving ? ZoomOut.duration(motion.fadeMs) : undefined} style={styles.empty}>
              <Orb state={orbState} size={size.orb} />
              <AppText variant="title" accessibilityRole="header" style={styles.center}>
                Kya karna hai aaj?
              </AppText>
              <AppText tone="text2" style={styles.center}>
                Likho, main sujhav dunga. Aap Confirm karoge tabhi save hoga.
              </AppText>
              <View style={styles.chips}>
                {SUGGESTIONS.map((example, index) => (
                  <Press
                    key={example}
                    testID={`suggestion-${index}`}
                    accessibilityLabel={`Likho: ${example}`}
                    accessibilityHint="Box mein bharta hai, bhejta nahi"
                    onPress={() => setText(example)}
                    style={styles.chip}>
                    <AppText variant="label">{example}</AppText>
                  </Press>
                ))}
              </View>
            </Animated.View>
          )}

          {items.map((item) => (
            <Animated.View key={item.id} entering={moving ? rise : undefined}>
              {item.kind === 'user' ? (
                <View style={styles.user}>
                  <AppText>{item.text}</AppText>
                </View>
              ) : (
                <View style={styles.assistant}>
                  {item.text !== '' && (
                    <View style={styles.reply}>
                      <OrbMark />
                      <AppText style={styles.flex} accessibilityLabel={money.spoken(money.text(item.text))}>
                        {money.text(item.text)}
                      </AppText>
                    </View>
                  )}
                  {item.web && <WebAnswerCard web={item.web} />}
                  {item.proposals.map((proposal) => (
                    <ActionPreview
                      key={proposal.id}
                      proposal={proposal}
                      today={today}
                      glow={proposal.id === firstOpen}
                      onStatus={onStatus}
                    />
                  ))}
                </View>
              )}
            </Animated.View>
          ))}

          {busy && (
            <Animated.View entering={moving ? rise : undefined} style={styles.reply}>
              {searching ? <Orb state="thinking" size={size.orbAvatar} /> : <OrbMark />}
              <AppText tone="text2" accessibilityLiveRegion="polite" style={styles.flex}>
                {searching ? 'Web par dekh raha hoon...' : 'Soch raha hoon...'}
              </AppText>
            </Animated.View>
          )}
        </ScrollView>

        {problem && (
          <View style={styles.problem}>
            <Banner flush alert testID="chat-error" tone={problem.tone}>
              {problem.text}
            </Banner>
          </View>
        )}

        <Composer text={text} onChangeText={setText} canSend={canSend} glow={hasText && !busy} onSend={() => void send()} />
      </KeyboardAvoidingView>
    </View>
  );
}

type ComposerProps = {
  text: string;
  onChangeText: (text: string) => void;
  canSend: boolean;
  glow: boolean;
  onSend: () => void;
};

/** The floating pill above the tab bar. Send is a gold circle, glowing only when there is text. */
function Composer({ text, onChangeText, canSend, glow, onSend }: ComposerProps) {
  const font = useTextStyle('body');
  return (
    <View style={styles.composer}>
      <View style={styles.pill}>
        <TextInput
          testID="chat-input"
          accessibilityLabel="Assistant ko likho"
          value={text}
          onChangeText={onChangeText}
          multiline
          maxLength={MESSAGE_MAX}
          placeholder="Likho... jaise 200 ka chai"
          placeholderTextColor={color.text2}
          selectionColor={color.gold}
          cursorColor={color.gold}
          keyboardAppearance="dark"
          style={[font, styles.input]}
        />
        <Press
          testID="chat-send"
          accessibilityLabel="Bhejo"
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={onSend}
          style={styles.sendSeat}>
          {glow && canSend && <Glow spread={glowToken.spread / 2} />}
          {/* Keyed, so each fill is its own view: Android can drop the corners of one that changes it. */}
          {canSend ? (
            <View key="on" style={[styles.send, styles.sendOn]}>
              <PaperPlaneRightIcon size={size.icon} color={color.onGold} weight="fill" />
            </View>
          ) : (
            <View key="off" style={[styles.send, styles.sendOff]}>
              <PaperPlaneRightIcon size={size.icon} color={color.text2} />
            </View>
          )}
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  page: { flex: 1, backgroundColor: color.base },
  header: {
    gap: space.xs,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  clearOfTools: { paddingRight: size.toolsGutter },
  emptyBox: { flexGrow: 1, justifyContent: 'center', paddingVertical: space.xxl },
  empty: { alignItems: 'center', gap: space.md, paddingHorizontal: space.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm, marginTop: space.md },
  chip: {
    minHeight: size.touch,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: stroke.control,
    borderColor: color.edge,
    backgroundColor: color.raised,
  },
  chat: { gap: space.lg, paddingHorizontal: space.lg, paddingVertical: space.lg },
  user: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.card,
    borderBottomRightRadius: space.sm,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.raised,
  },
  assistant: { gap: space.md },
  reply: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  problem: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  composer: { paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.md },
  pill: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    paddingLeft: space.xl,
    paddingRight: space.xs,
    paddingVertical: space.xs,
    borderRadius: radius.composer,
    borderWidth: 1,
    borderColor: color.edge,
    backgroundColor: color.raised,
  },
  input: {
    flex: 1,
    minHeight: size.touch,
    maxHeight: size.multilineMax,
    color: color.text,
    paddingVertical: space.md,
  },
  sendSeat: { justifyContent: 'center' },
  send: {
    width: size.send,
    height: size.send,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOn: { backgroundColor: color.gold },
  sendOff: { backgroundColor: color.surface },
});
