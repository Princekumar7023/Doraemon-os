/** The loading, failed and out-of-date states of Home's cards. */
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { WarningCircleIcon, WifiSlashIcon } from '@/components/ui/icons';
import { failureKind, failureText } from '@/lib/errors';
import { color, radius, size, space, stroke } from '@/theme/theme';

const isOffline = (error: unknown) => failureKind(error) === 'network';

/** The card still shows what it had; this says that it could not be checked again. */
export function Stale({ error }: { error: unknown }) {
  const IconShape = isOffline(error) ? WifiSlashIcon : WarningCircleIcon;
  return (
    <View style={styles.meta}>
      <IconShape size={size.iconSmall} color={color.text} />
      <AppText variant="caption" style={styles.shrink}>
        {isOffline(error)
          ? 'Net nahi hai, purana data dikh raha hai.'
          : 'Refresh nahi hua, purana data dikh raha hai.'}
      </AppText>
    </View>
  );
}

/** A still shape in the card's place: nothing on Home loops. */
export function CardLoading({ testID }: { testID: string }) {
  return (
    <View testID={testID} accessible accessibilityLabel="Load ho raha hai" style={styles.plain}>
      <View style={[styles.line, styles.short]} />
      <View style={styles.line} />
    </View>
  );
}

type CardFailedProps = { testID: string; failed: string; error: unknown; onRetry: () => void };

/** Nothing to show: what went wrong, in words, and a way to try again. */
export function CardFailed({ testID, failed, error, onRetry }: CardFailedProps) {
  const IconShape = isOffline(error) ? WifiSlashIcon : WarningCircleIcon;
  return (
    <View testID={`${testID}-error`} style={styles.plain}>
      <View style={styles.meta}>
        <IconShape size={size.icon} color={color.gold} />
        <AppText variant="label" style={styles.shrink}>
          {failureText(error, failed, `Net nahi hai. ${failed}`)}
        </AppText>
      </View>
      <Button testID={`${testID}-retry`} variant="ghost" label="Phir try karo" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  plain: {
    flexGrow: 1,
    padding: space.lg,
    gap: space.md,
    borderRadius: radius.card,
    borderWidth: stroke.divider,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  line: { height: space.md, borderRadius: radius.pill, backgroundColor: color.raised },
  short: { width: '60%' },
});
