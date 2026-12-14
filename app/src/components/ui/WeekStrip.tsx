import { StyleSheet, View } from 'react-native';

import { color, maxFontScale, radius, size, space, stroke } from '@/theme/theme';

import { AppText } from './AppText';
import { CheckIcon } from './icons';
import { Press } from './Press';

export type WeekDay = {
  /** YYYY-MM-DD, an India date. */
  day: string;
  /** "Mon". */
  name: string;
  date: number;
  today: boolean;
  selected?: boolean;
  /** A tick under the date, or a dot. */
  mark?: 'done' | 'dot';
  /** The day in words, for screen readers. */
  label: string;
};

type Props = {
  days: WeekDay[];
  /** Left out: the strip only shows. */
  onPick?: (day: string) => void;
  testID: string;
};

/** Monday to Sunday. The chosen day is a solid cream pill; today keeps an outline. */
export function WeekStrip({ days, onPick, testID }: Props) {
  return (
    <View testID={testID} style={styles.strip}>
      {days.map((one) => {
        const ink = one.selected ? 'onGold' : 'text';
        const inside = (
          // Keyed by its look, so that Android never has to change a rounded view's fill.
          <View
            key={one.selected ? 'on' : 'off'}
            style={[styles.pill, one.selected ? styles.selected : one.today && styles.today]}>
            <AppText variant="caption" tone={one.selected ? ink : 'text2'} numberOfLines={1} maxFontSizeMultiplier={maxFontScale.tab}>
              {one.name}
            </AppText>
            <AppText variant="strong" tone={ink} numberOfLines={1} maxFontSizeMultiplier={maxFontScale.tab}>
              {one.date}
            </AppText>
            <View style={styles.mark}>
              {one.mark === 'done' && (
                <CheckIcon size={size.iconSmall} color={one.selected ? color.onGold : color.green} weight="bold" />
              )}
              {one.mark === 'dot' && <View style={[styles.dot, one.selected && styles.dotSelected]} />}
            </View>
          </View>
        );
        return onPick ? (
          <Press
            key={one.day}
            testID={`${testID}-${one.day}`}
            accessibilityLabel={one.label}
            accessibilityState={{ selected: Boolean(one.selected) }}
            onPress={() => onPick(one.day)}
            containerStyle={styles.cell}
            style={styles.seat}>
            {inside}
          </Press>
        ) : (
          <View key={one.day} testID={`${testID}-${one.day}`} accessible accessibilityLabel={one.label} style={styles.cell}>
            {inside}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row' },
  cell: { flex: 1, minHeight: size.touch },
  seat: { alignItems: 'stretch' },
  pill: {
    alignItems: 'center',
    marginHorizontal: space.xs / 2,
    paddingVertical: space.xs,
    borderRadius: radius.input,
    borderWidth: stroke.control,
    borderColor: color.base,
  },
  today: { borderColor: color.edge },
  selected: { backgroundColor: color.text, borderColor: color.text },
  mark: { height: size.iconSmall, alignItems: 'center', justifyContent: 'center' },
  dot: { width: size.weekDot, height: size.weekDot, borderRadius: radius.pill, backgroundColor: color.blue },
  dotSelected: { backgroundColor: color.onGold },
});
