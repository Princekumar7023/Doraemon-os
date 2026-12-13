/** How a task's or a note's reminder repeats and how loudly it arrives. */
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { REPEAT_LABELS, REPEATS, STYLE_LABELS, STYLES, type Repeat, type RemindStyle } from '@/lib/repeat';
import { space } from '@/theme/theme';

const STYLE_HINTS: Record<RemindStyle, string> = {
  alarm: 'Alarm: aawaz aur vibration ke saath.',
  banner: 'Banner: chupchaap notification, bina aawaz.',
};

type Props = {
  repeat: Repeat;
  style: RemindStyle;
  onRepeat: (repeat: Repeat) => void;
  onStyle: (style: RemindStyle) => void;
  disabled?: boolean;
};

export function ReminderOptions({ repeat, style, onRepeat, onStyle, disabled }: Props) {
  return (
    <View style={styles.box}>
      <AppText variant="label" tone="text2">
        Repeat
      </AppText>
      <View style={styles.line}>
        {REPEATS.map((value) => (
          <Chip
            key={value}
            testID={`repeat-${value}`}
            accessibilityRole="radio"
            label={REPEAT_LABELS[value]}
            selected={repeat === value}
            onPress={() => onRepeat(value)}
            disabled={disabled}
          />
        ))}
      </View>
      <AppText variant="label" tone="text2">
        Reminder kaisa
      </AppText>
      <View style={styles.line}>
        {STYLES.map((value) => (
          <Chip
            key={value}
            testID={`style-${value}`}
            accessibilityRole="radio"
            label={STYLE_LABELS[value]}
            selected={style === value}
            onPress={() => onStyle(value)}
            disabled={disabled}
          />
        ))}
      </View>
      <AppText variant="caption" tone="text2">
        {STYLE_HINTS[style]}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
