/** The five things done most, one tap away. */
import { useRouter } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { DropIcon, NotePencilIcon, PlusIcon, TimerIcon, WalletIcon, type Icon } from '@/components/ui/icons';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TintedCard } from '@/components/ui/TintedCard';
import { maxFontScale, semantic, size, space, type Tone } from '@/theme/theme';

export function QuickActions({ onNote }: { onNote: () => void }) {
  const router = useRouter();
  return (
    <View style={styles.box}>
      <SectionHeader title="Quick actions" />
      <View style={styles.row}>
        <Action testID="quick-focus" tone="focus" icon={TimerIcon} label="Focus Timer" onPress={() => router.push('/more/focus')} />
        <Action testID="quick-task" tone="tasks" icon={PlusIcon} label="Add Task" onPress={() => router.navigate('/tasks?new=1')} />
        <Action testID="quick-expense" tone="money" icon={WalletIcon} label="Add Expense" onPress={() => router.navigate('/money?add=1')} />
        <Action testID="quick-water" tone="water" icon={DropIcon} label="Log Water" onPress={() => router.push('/more/water')} />
        <Action testID="quick-note" tone="notes" icon={NotePencilIcon} label="Add Note" onPress={onNote} />
      </View>
    </View>
  );
}

type ActionProps = { testID: string; tone: Tone; icon: Icon; label: string; onPress: () => void };

function Action({ testID, tone, icon: IconShape, label, onPress }: ActionProps) {
  const { fontScale } = useWindowDimensions();
  const basis = size.statMin * Math.min(maxFontScale.chart, Math.max(1, fontScale));
  return (
    <TintedCard
      tone={tone}
      testID={testID}
      accessibilityLabel={label}
      onPress={onPress}
      containerStyle={[styles.seat, { flexBasis: basis }]}
      style={styles.action}>
      <IconShape size={size.icon} color={semantic[tone]} />
      <AppText variant="caption" style={styles.center}>
        {label}
      </AppText>
    </TintedCard>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  seat: { flexGrow: 1 },
  action: { flexGrow: 1, minHeight: size.touch, alignItems: 'center', padding: space.md, gap: space.xs },
  center: { textAlign: 'center' },
});
