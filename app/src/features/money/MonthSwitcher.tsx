import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/IconButton';
import { CaretLeftIcon, CaretRightIcon } from '@/components/ui/icons';
import { monthLabel, monthOf, shiftMonth } from '@/features/budgets/logic';
import { space } from '@/theme/theme';

/** The oldest month that can be opened: the app treats older dates as mistakes. */
const FIRST_MONTH = '2000-01';

type Props = {
  month: string;
  /** India's date: the switcher does not go past its month. */
  today: string;
  onChange: (month: string) => void;
};

export function MonthSwitcher({ month, today, onChange }: Props) {
  return (
    <View style={styles.row}>
      <IconButton
        testID="month-prev"
        icon={CaretLeftIcon}
        label="Pichhla mahina"
        disabled={month <= FIRST_MONTH}
        onPress={() => onChange(shiftMonth(month, -1))}
      />
      <AppText testID="month-label" variant="heading" accessibilityLiveRegion="polite" style={styles.name}>
        {monthLabel(month)}
      </AppText>
      <IconButton
        testID="month-next"
        icon={CaretRightIcon}
        label="Agla mahina"
        disabled={month >= monthOf(today)}
        onPress={() => onChange(shiftMonth(month, 1))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm },
  name: { flex: 1, textAlign: 'center' },
});
