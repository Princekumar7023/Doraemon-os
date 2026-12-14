/** Narrows the Transactions list to one tag, and says what that tag adds up to. */
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { useAmounts } from '@/lib/privacy';
import { space } from '@/theme/theme';

import type { Transaction } from './logic';
import { pastTags, tagTotal } from './tags';

type Props = {
  rows: Transaction[];
  /** The rows of the month being shown. */
  monthRows: Transaction[];
  tag: string | null;
  onChange: (tag: string | null) => void;
};

export function TagFilter({ rows, monthRows, tag, onChange }: Props) {
  const money = useAmounts();
  const tags = pastTags(rows);
  if (tags.length === 0) return null;

  const words = (name: string, of: Transaction[]) => {
    const { count, expense, income } = tagTotal(of, tag!);
    const sums = [
      expense > 0 || income === 0 ? `Kharch ${money.show(expense)}` : null,
      income > 0 ? `Aaya ${money.show(income)}` : null,
    ].filter(Boolean);
    return `${name}: ${sums.join(' · ')} (${count})`;
  };
  const shown = tag ? [words('Is mahine', monthRows), words('Ab tak', rows)] : [];

  return (
    <View style={styles.box}>
      <View style={styles.line} accessibilityRole="radiogroup">
        <Chip
          testID="tag-all"
          accessibilityRole="radio"
          label="Sab"
          selected={tag === null}
          onPress={() => onChange(null)}
        />
        {tags.map((name) => (
          <Chip
            key={name}
            testID={`tag-${name}`}
            accessibilityRole="radio"
            label={`#${name}`}
            selected={tag === name}
            onPress={() => onChange(tag === name ? null : name)}
          />
        ))}
      </View>
      {tag && (
        <View testID="tag-total">
          {shown.map((line) => (
            <AppText key={line} variant="strong" accessibilityLabel={money.spoken(line)}>
              {line}
            </AppText>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingHorizontal: space.xl, paddingTop: space.md, gap: space.sm },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
