import { StyleSheet, View } from 'react-native';

import { color, radius, space, stroke } from '@/theme/theme';

import { AppText } from './AppText';

/** A small word about a line, such as "Split". Not a control: `Chip` is the one you press. */
export function Badge({ label, testID }: { label: string; testID?: string }) {
  return (
    <View testID={testID} style={styles.badge}>
      <AppText variant="caption" tone="text2">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderWidth: stroke.control,
    borderColor: color.border,
    paddingHorizontal: space.sm,
  },
});
