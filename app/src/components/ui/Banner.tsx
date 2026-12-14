import { StyleSheet, View } from 'react-native';

import { color, radius, size, space, stroke } from '@/theme/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { CheckIcon, WarningCircleIcon, WifiSlashIcon, type Icon } from './icons';

export type BannerTone = 'error' | 'warning' | 'offline';

const ICONS: Record<BannerTone, Icon> = {
  error: WarningCircleIcon,
  warning: WarningCircleIcon,
  offline: WifiSlashIcon,
};

type Props = {
  children: string;
  tone?: BannerTone;
  /** No margins of its own, where the place it sits already has them. */
  flush?: boolean;
  /** Announced as an alert. Errors are by default. */
  alert?: boolean;
  testID?: string;
};

/** Something went wrong or is worth knowing. The icon and the words say which. */
export function Banner({ children, tone = 'error', flush, alert = tone === 'error', testID }: Props) {
  const IconShape = ICONS[tone];
  return (
    <View style={[styles.banner, !flush && styles.inset]}>
      <IconShape size={size.icon} color={color.gold} weight={tone === 'error' ? 'fill' : 'regular'} />
      <AppText testID={testID} variant="label" accessibilityRole={alert ? 'alert' : undefined} style={styles.text}>
        {children}
      </AppText>
    </View>
  );
}

type ToastProps = {
  children: string;
  /** A way back, such as "Undo". */
  action?: { label: string; onPress: () => void; testID?: string };
};

/** A short word that something worked. The caller places and removes it. */
export function Toast({ children, action }: ToastProps) {
  return (
    <View style={styles.toast} accessibilityLiveRegion="polite">
      <CheckIcon size={size.icon} color={color.green} weight="bold" />
      <AppText variant="label" style={styles.text}>
        {children}
      </AppText>
      {action && (
        <Button testID={action.testID} variant="ghost" label={action.label} onPress={action.onPress} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.button,
    borderWidth: stroke.divider,
    borderColor: color.border,
    backgroundColor: color.raised,
  },
  inset: { marginHorizontal: space.xl, marginVertical: space.xs },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: size.touch,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.button,
    borderWidth: stroke.divider,
    borderColor: color.border,
    backgroundColor: color.raised,
  },
  text: { flex: 1 },
});
