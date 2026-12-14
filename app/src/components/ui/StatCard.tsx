import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { maxFontScale, semantic, size, space, type Tone } from '@/theme/theme';

import { AppText } from './AppText';
import type { Icon } from './icons';
import { ProgressBar } from './ProgressBar';
import { TintedCard } from './TintedCard';

type Props = {
  tone: Tone;
  icon: Icon;
  /** The figure as shown; a dash while unknown. */
  value: string;
  /** What the figure is. */
  label: string;
  /** A second line, such as the share of the goal. */
  note?: string;
  /** 0 to 100 for the mini bar. */
  percent: number;
  onPress: () => void;
  testID: string;
  /** The whole card in words, for screen readers. */
  accessibilityLabel: string;
};

/** A small live figure with its mini progress bar. Several sit in a row and wrap with large text. */
export function StatCard({ tone, icon: IconShape, value, label, note, percent, onPress, testID, accessibilityLabel }: Props) {
  const { fontScale } = useWindowDimensions();
  const basis = size.statMin * Math.min(maxFontScale.chart, Math.max(1, fontScale));
  return (
    <TintedCard
      tone={tone}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      containerStyle={[styles.seat, { flexBasis: basis }]}
      style={styles.card}>
      <IconShape size={size.icon} color={semantic[tone]} />
      <AppText variant="amount" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={maxFontScale.chart}>
        {value}
      </AppText>
      <AppText variant="caption">{label}</AppText>
      <View style={styles.bottom}>
        <ProgressBar mini testID={`${testID}-bar`} label={label} percent={percent} tone={toneOf(tone)} />
        {note !== undefined && (
          <AppText variant="caption" tone="text2">
            {note}
          </AppText>
        )}
      </View>
    </TintedCard>
  );
}

const TONES = {
  danger: 'danger',
  good: 'green',
  warning: 'orange',
  tasks: 'blue',
  money: 'pink',
  health: 'green',
  water: 'sky',
  calories: 'coral',
  notes: 'yellow',
  habits: 'purple',
  focus: 'indigo',
  learn: 'teal',
  news: 'slate',
} as const;

/** The colour's own name, for the pieces that take one. */
export const toneOf = (tone: Tone) => TONES[tone];

const styles = StyleSheet.create({
  seat: { flexGrow: 1 },
  card: { flexGrow: 1, padding: space.md, gap: space.xs },
  // The bars of a row line up however long the words above are.
  bottom: { marginTop: 'auto', gap: space.xs },
});
