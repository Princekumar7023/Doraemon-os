import { StyleSheet, View } from 'react-native';

import { color, radius, size, space } from '@/theme/theme';

import { AppText } from './AppText';
import { CheckIcon, WarningCircleIcon, WifiSlashIcon, type Icon } from './icons';

export type BannerTone = 'error' | 'warning' | 'offline';

const ICONS: Record<BannerTone, Icon> = {
  error: WarningCircleIcon,
  warning: WarningCircleIcon,
  offline: WifiSlashIcon,
};

type Props = { children: string; tone?: BannerTone; testID?: string };

/** Something went wrong or is worth knowing. The icon and the words say which. */
export function Banner({ children, tone = 'error', testID }: Props) {
  const IconShape = ICONS[tone];
  return (
    <View style={styles.banner}>
      <IconShape size={size.icon} color={color.yellow} weight={tone === 'error' ? 'fill' : 'regular'} />
      <AppText
        testID={testID}
        variant="label"
        accessibilityRole={tone === 'error' ? 'alert' : undefined}
        style={styles.text}>
        {children}
      </AppText>
    </View>
  );
}

/** A short word that something worked. The caller places and removes it. */
export function Toast({ children }: { children: string }) {
  return (
    <View style={styles.toast} accessibilityLiveRegion="polite">
      <CheckIcon size={size.icon} color={color.green} weight="bold" />
      <AppText variant="label" style={styles.text}>
        {children}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginHorizontal: space.xl,
    marginVertical: space.xs,
    padding: space.md,
    borderRadius: radius.input,
    backgroundColor: color.higher,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: size.touch,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.input,
    backgroundColor: color.top,
  },
  text: { flex: 1 },
});
