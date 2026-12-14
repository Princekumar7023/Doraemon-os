/** More > Suggestions: every open card, newest first; a tap opens it as a sheet. */
import { useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { Row } from '@/components/ui/Row';
import { Skeleton } from '@/components/ui/Skeleton';
import { failureKind, failureText } from '@/lib/errors';
import { color, size, space } from '@/theme/theme';

import { noticedText, type CalendarEvent } from './logic';
import { SourceTile } from './parts';
import { useSuggestions } from './queries';
import { SuggestionSheet } from './SuggestionSheet';

type Props = {
  /** The next 14 days of Calendar, or null when it is not connected. */
  events?: CalendarEvent[] | null;
  /** Extra parts under the list, such as "Aage ke events" and the Google banner. */
  footer?: ReactNode;
  header?: ReactNode;
  /** Pull to refresh: also checks the sources, when connected. */
  onRefresh?: () => Promise<void>;
};

export function SuggestionsScreen({ events = null, footer, header, onRefresh }: Props) {
  const list = useSuggestions();
  const entering = useEntering(list.data !== undefined);
  const [openId, setOpenId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const open = list.data?.find((row) => row.id === openId) ?? null;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([list.refetch(), onRefresh?.()]);
    } finally {
      setRefreshing(false);
    }
  };

  let body: ReactNode;
  if (!list.data) {
    body = list.isError ? (
      <EmptyState
        mascot="sleepy"
        title="Suggestions load nahi hue"
        message={failureText(list.error, 'Thodi der baad phir try karo.', 'Net nahi hai. Net aane par phir try karo.')}
        action={<Button variant="ghost" testID="suggestions-retry" label="Phir try karo" onPress={() => void list.refetch()} />}
      />
    ) : (
      <Skeleton testID="suggestions-loading" rows={4} />
    );
  } else if (list.data.length === 0) {
    body = (
      <EmptyState
        mascot="happy"
        title="Abhi kuch karna baaki nahi"
        message="Mail, share ya calendar se kaam ki baat aayi to yahan card banega."
      />
    );
  } else {
    body = (
      <View>
        {list.isError && (
          <Banner tone={failureKind(list.error) === 'network' ? 'offline' : 'warning'}>
            Refresh nahi hua, purani list dikh rahi hai.
          </Banner>
        )}
        {list.data.map((row, index) => (
          <Enter key={row.id} index={index} entering={entering}>
            <Row testID={`suggestion-${row.id}`} onPress={() => setOpenId(row.id)} accessibilityLabel={`${row.title}. ${row.why}`}>
              <SourceTile kind={row.source_kind} />
              <View style={styles.flex}>
                <AppText variant="strong" numberOfLines={2}>
                  {row.title}
                </AppText>
                {row.why ? (
                  <AppText variant="label" tone="text2" numberOfLines={1}>
                    {row.why}
                  </AppText>
                ) : null}
                <AppText variant="caption" tone="text2">
                  {noticedText(row.noticed_at)}
                </AppText>
              </View>
            </Row>
          </Enter>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <ScrollView
        testID="suggestions-scroll"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} colors={[color.gold]} progressBackgroundColor={color.raised} />
        }>
        {header}
        {body}
        {footer}
      </ScrollView>
      {open && <SuggestionSheet suggestion={open} events={events} onClose={() => setOpenId(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.base },
  content: { paddingBottom: space.xxxl, gap: space.md, minHeight: size.touch },
  flex: { flex: 1 },
});
