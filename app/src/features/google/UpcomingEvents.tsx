/** "Aage ke events": the next 14 days of Calendar, under the suggestions. */
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { CalendarBlankIcon } from '@/components/ui/icons';
import { Press } from '@/components/ui/Press';
import { Skeleton } from '@/components/ui/Skeleton';
import { eventWhen } from '@/features/suggestions/logic';
import { color, size, space, stroke } from '@/theme/theme';

import type { useUpcomingEvents } from './calendar';

const SHOWN = 8;

export function UpcomingEvents({ today, calendar }: { today: string; calendar: ReturnType<typeof useUpcomingEvents> }) {
  if (!calendar.connected) return null;
  return (
    <View testID="upcoming-events" style={styles.box}>
      <AppText variant="heading" accessibilityRole="header">
        Aage ke events
      </AppText>
      {calendar.isError ? (
        <AppText variant="label" tone="text2">
          Calendar load nahi hua. Neeche kheench kar phir try karo.
        </AppText>
      ) : !calendar.data ? (
        <Skeleton testID="upcoming-loading" rows={2} />
      ) : calendar.data.length === 0 ? (
        <AppText variant="label" tone="text2">
          Agle 14 din mein koi event nahi.
        </AppText>
      ) : (
        calendar.data.slice(0, SHOWN).map((event) => {
          const body = (
            <>
              <CalendarBlankIcon size={size.iconSmall} color={color.blue} />
              <View style={styles.flex}>
                <AppText variant="strong" numberOfLines={1}>
                  {event.title}
                </AppText>
                <AppText variant="caption" tone="text2">
                  {eventWhen(event, today)}
                </AppText>
              </View>
            </>
          );
          const link = event.link;
          return link ? (
            <Press key={event.id} testID={`event-${event.id}`} accessibilityRole="link" onPress={() => void Linking.openURL(link).catch(() => {})} style={styles.row}>
              {body}
            </Press>
          ) : (
            <View key={event.id} testID={`event-${event.id}`} style={styles.row}>
              {body}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm, paddingHorizontal: space.xl, paddingTop: space.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: size.touch,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.border,
  },
  flex: { flex: 1 },
});
