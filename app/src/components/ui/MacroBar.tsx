import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/theme';

import { AppText } from './AppText';
import { ProgressBar } from './ProgressBar';

type Props = {
  label: string;
  tone: 'green' | 'yellow' | 'blue' | 'purple';
  /** Grams eaten; null when unknown. */
  eaten: number | null;
  /** Grams aimed at; null without a plan. */
  target: number | null;
  testID: string;
};

/** One nutrient against its target, always in words and numbers as well as colour. */
export function MacroBar({ label, tone, eaten, target, testID }: Props) {
  const share = eaten !== null && target ? Math.round((eaten / target) * 100) : null;
  const figures = `${eaten === null ? '—' : eaten} g${target === null ? '' : ` / ${target} g`}${share === null ? '' : ` · ${share}%`}`;
  return (
    <View testID={testID} style={styles.box}>
      <View style={styles.line}>
        <AppText variant="strong" style={styles.label}>
          {label}
        </AppText>
        <AppText variant="label" tone="text2">
          {figures}
        </AppText>
      </View>
      <ProgressBar label={`${label}: ${figures}`} percent={share ?? 0} tone={tone} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xs },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space.sm },
  label: { flexGrow: 1 },
});
