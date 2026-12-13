import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { color, size, space, stroke } from '@/theme/theme';

import { AppText } from './AppText';

type Props = {
  label: string;
  /** One line about what it does. */
  hint: string;
  value: boolean;
  onChange: (value: boolean) => void;
  testID?: string;
};

/** A setting that is on or off. The whole line is the switch, so it is easy to hit. */
export function ToggleRow({ label, hint, value, onChange, testID }: Props) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={`${label}. ${hint}`}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[styles.row, pressed && styles.pressed]}>
      <View style={styles.words}>
        <AppText variant="strong">{label}</AppText>
        <AppText variant="caption" tone="text2">
          {hint}
        </AppText>
      </View>
      {/* Only the picture of the state: the line above takes the touch and speaks. */}
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Switch
          value={value}
          trackColor={{ false: color.edge, true: color.gold }}
          thumbColor={value ? color.onGold : color.text}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.border,
  },
  pressed: { backgroundColor: color.raised },
  words: { flex: 1 },
});
