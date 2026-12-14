import { StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { LightbulbIcon } from '@/components/ui/icons';
import { TintedCard } from '@/components/ui/TintedCard';
import { semantic, size, space } from '@/theme/theme';

import { useTip } from './useDay';

export function TipCard() {
  const tip = useTip();
  if (!tip) return null;
  return (
    <TintedCard tone="health" testID="health-tip" containerStyle={styles.inset} style={styles.card}>
      <LightbulbIcon size={size.icon} color={semantic.health} />
      <AppText variant="label" style={styles.text}>
        {tip}
      </AppText>
    </TintedCard>
  );
}

const styles = StyleSheet.create({
  inset: { marginHorizontal: space.xl },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  text: { flex: 1 },
});
