/** More > Learn: today's card, a card per topic, and the ones already seen or saved. */
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { BookmarkSimpleIcon } from '@/components/ui/icons';
import { tick } from '@/components/ui/Press';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TintedCard } from '@/components/ui/TintedCard';
import { TileEnter } from '@/features/home/TileEnter';
import { semantic, size, space } from '@/theme/theme';

import { CardText, LearnCard } from './LearnCard';
import { cardStyle, problemText, Shimmer } from './parts';
import { useRecentCards } from './queries';
import { toggleSavedCard, useSavedCards } from './savedCards';
import { TOPICS, type TopicId } from './topics';
import type { LearnCard as Card } from './validators';

export function LearnScreen() {
  const insets = useSafeAreaInsets();
  const [topic, setTopic] = useState<TopicId | null>(null);

  return (
    <Screen topInset={false}>
      <ScrollView testID="learn-scroll" contentContainerStyle={[styles.body, { paddingBottom: space.xl + insets.bottom }]}>
        <AppText tone="text2">Roz thoda naya, do minute mein.</AppText>
        <TileEnter index={0}>
          <LearnCard />
        </TileEnter>

        <SectionHeader title="Topics" />
        <View style={styles.tiles}>
          {TOPICS.map(({ id, label, icon: IconShape, tone }) => (
            <TintedCard
              key={id}
              tone={tone}
              testID={`learn-topic-${id}`}
              accessibilityLabel={`${label} ka card`}
              onPress={() => setTopic(id)}
              containerStyle={styles.tile}
              style={styles.tileBody}>
              <IconShape size={size.icon} color={semantic[tone]} />
              <AppText variant="label">{label}</AppText>
              {topic === id && (
                <AppText variant="caption" tone="text2">
                  Neeche khula hai
                </AppText>
              )}
            </TintedCard>
          ))}
        </View>
        {/* Keyed, so that each topic starts clean. */}
        {topic && <LearnCard key={topic} topic={topic} />}

        <QuickBites />
      </ScrollView>
    </Screen>
  );
}

function QuickBites() {
  const [tab, setTab] = useState<'recent' | 'saved'>('recent');
  const recent = useRecentCards();
  const saved = useSavedCards();
  const cards = tab === 'saved' ? saved : recent.data;

  return (
    <View style={styles.bites}>
      <SectionHeader title="Quick bites" />
      <View style={styles.tabs}>
        <Chip testID="bites-recent" accessibilityRole="tab" label="Recent" selected={tab === 'recent'} onPress={() => setTab('recent')} />
        <Chip testID="bites-saved" accessibilityRole="tab" label="Saved" selected={tab === 'saved'} onPress={() => setTab('saved')} />
      </View>
      {cards === undefined ? (
        recent.isError ? (
          <AppText variant="caption">{problemText(recent.error, 'Purane card load nahi hue.')}</AppText>
        ) : (
          <Shimmer testID="bites-loading" />
        )
      ) : cards.length === 0 ? (
        <EmptyState
          mascot="happy"
          title={tab === 'saved' ? 'Koi saved card nahi.' : 'Abhi koi card nahi.'}
          message={tab === 'saved' ? 'Card par bookmark dabao.' : 'Upar se koi topic chuno.'}
        />
      ) : (
        cards.map((card) => <Bite key={card.title} card={card} />)
      )}
    </View>
  );
}

function Bite({ card }: { card: Card }) {
  const saved = useSavedCards().some((one) => one.title === card.title);
  return (
    <View testID="bite" style={cardStyle}>
      <View style={styles.biteHead}>
        <AppText variant="caption" tone="text2" style={styles.biteTopic}>
          {card.topic}
        </AppText>
        <IconButton
          testID="bite-save"
          icon={BookmarkSimpleIcon}
          filled={saved}
          label={saved ? 'Saved se hatao' : 'Card save karo'}
          onPress={() => {
            tick();
            toggleSavedCard(card);
          }}
        />
      </View>
      <CardText card={card} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.xl, gap: space.lg },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tile: { flexGrow: 1, flexBasis: size.tileMin },
  tileBody: { flexGrow: 1 },
  bites: { gap: space.md },
  tabs: { flexDirection: 'row', gap: space.sm },
  biteHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  biteTopic: { flex: 1 },
});
