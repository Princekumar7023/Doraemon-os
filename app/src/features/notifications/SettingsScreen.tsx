import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { KeyboardAvoidingView, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { TintedCard } from '@/components/ui/TintedCard';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { ConnectionsSection } from '@/features/google/ConnectionsSection';
import { GoalsForm } from '@/features/settings/GoalsForm';
import { formatTime } from '@/features/tasks/logic';
import { useAuth } from '@/lib/auth';
import { failureText } from '@/lib/errors';
import { pickedTime, pickerValue } from '@/lib/picker';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import { ensureNotificationPermission, usePermissionState } from './permissions';
import { useReminderPrefs, useSaveReminderPrefs, type ReminderPrefs } from './prefs';
import { scheduleTestReminder } from './schedule';

export function SettingsScreen() {
  const { session, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();
  const userId = session?.user?.id;

  return (
    <Screen topInset={false}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView
          contentContainerStyle={[styles.body, { paddingBottom: space.xl + insets.bottom }]}
          keyboardShouldPersistTaps="handled">
          {userId && (
            <TintedCard tone="news">
              <GoalsForm userId={userId} />
            </TintedCard>
          )}
          {userId && (
            <TintedCard tone="news">
              <Reminders userId={userId} />
            </TintedCard>
          )}
          <ConnectionsSection />
          <TintedCard tone="news">
            <AppText variant="heading" accessibilityRole="header">
              Locked notes
            </AppText>
            <AppText variant="caption" tone="text2">
              Lock sirf is app ke andar hai (fingerprint ya phone PIN). Locked note ka title list mein
              dikhta hai; uska text Home, search, reminder ya AI ko nahi jaata. Yeh encryption nahi
              hai.
            </AppText>
          </TintedCard>
          <TintedCard tone="news">
            <AppText variant="caption" tone="text2">
              Signed in as
            </AppText>
            <AppText variant="strong">
              {session?.user?.email}
            </AppText>
            <Button
              testID="sign-out"
              variant="ghost"
              label={busy ? 'Signing out…' : 'Sign out'}
              busy={busy}
              onPress={() => {
                setBusy(true);
                signOut();
              }}
            />
          </TintedCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

type SwitchKey = Exclude<keyof ReminderPrefs, 'briefing_time'>;

function Reminders({ userId }: { userId: string }) {
  const prefs = useReminderPrefs();
  const save = useSaveReminderPrefs();
  const permission = usePermissionState();
  const today = useToday();
  const [picking, setPicking] = useState(false);

  const heading = (
    <AppText variant="heading" accessibilityRole="header">
      Reminders
    </AppText>
  );

  if (!prefs.data) {
    return (
      <View style={styles.section}>
        {heading}
        {!prefs.isError ? (
          <Skeleton testID="reminders-loading" />
        ) : (
          <>
            <AppText>
              {failureText(
                prefs.error,
                'Reminder settings load nahi hue.',
                'Net nahi hai. Reminder settings load nahi hue.',
              )}
            </AppText>
            <Button
              testID="reminders-retry"
              variant="ghost"
              label="Phir try karo"
              onPress={() => void prefs.refetch()}
            />
          </>
        )}
      </View>
    );
  }

  const values = prefs.data;
  const change = (patch: Partial<ReminderPrefs>) => save.mutate({ userId, patch });
  const toggle = (key: SwitchKey) => (on: boolean) => {
    change({ [key]: on });
    // Turning one on is the moment to ask, if the phone does not allow notifications yet.
    if (on && permission !== 'granted') void ensureNotificationPermission();
  };

  const allow = async () => {
    if (permission === 'blocked') await Linking.openSettings().catch(() => {});
    else await ensureNotificationPermission();
  };

  return (
    <View style={styles.section}>
      {heading}

      {permission !== null && permission !== 'granted' && (
        <View testID="notifications-off" style={styles.off}>
          <Banner tone="warning" flush>
            Notification permission band hai, isliye koi reminder nahi aayega. Baaki app waise hi
            chalega.
          </Banner>
          <Button
            testID="allow-notifications"
            variant="ghost"
            label={permission === 'blocked' ? 'Phone settings kholo' : 'Allow notifications'}
            onPress={() => void allow()}
          />
        </View>
      )}

      <ToggleRow
        testID="reminder-task"
        label="Task reminders"
        hint="Due time par; sirf date ho to subah 9 baje. Notes aur bills ke reminder bhi."
        value={values.task_reminders}
        onChange={toggle('task_reminders')}
      />
      <ToggleRow
        testID="reminder-briefing"
        label="Morning briefing"
        hint="Roz neeche wale time par. Tap karo to Home par briefing khulti hai."
        value={values.briefing_reminder}
        onChange={toggle('briefing_reminder')}
      />
      <Button
        testID="briefing-time"
        variant="ghost"
        label={formatTime(values.briefing_time)}
        accessibilityLabel={`Briefing time, ${formatTime(values.briefing_time)} IST`}
        disabled={!values.briefing_reminder}
        onPress={() => setPicking(true)}
      />
      {picking && (
        <DateTimePicker
          mode="time"
          presentation="dialog"
          value={pickerValue(today, values.briefing_time)}
          onValueChange={(_event: unknown, date: Date) => {
            setPicking(false);
            change({ briefing_time: pickedTime(date) });
          }}
          onDismiss={() => setPicking(false)}
        />
      )}
      <ToggleRow
        testID="reminder-water"
        label="Water reminders"
        hint="Har 2 ghante, 9 AM se 9 PM."
        value={values.water_reminders}
        onChange={toggle('water_reminders')}
      />
      <ToggleRow
        testID="reminder-budget"
        label="Budget alerts"
        hint="Budget ke 80% aur 100% par. Budget: Money tab mein “Budget aur bachat”."
        value={values.budget_alerts}
        onChange={toggle('budget_alerts')}
      />

      {save.isError && (
        <Banner testID="reminder-error" flush>
          {failureText(
            save.error,
            'Reminder setting save nahi hui.',
            'Setting save nahi hui. Internet check karke phir try karo.',
          )}
        </Banner>
      )}
      <TestReminder />

      <AppText variant="caption" tone="text2">
        Times India (IST) ke hain. Reminder late aaye to phone ki settings mein Doraemon ki battery
        “Unrestricted” karo.
      </AppText>
    </View>
  );
}

const TEST_RESULT = {
  set: '1 minute mein test reminder aayega. App band karke dekho.',
  denied: 'Notification permission band hai, isliye test reminder nahi laga.',
  failed: 'Test reminder nahi laga. Phir try karo.',
} as const;

/** A reminder a minute ahead, to check the phone without making a task. */
function TestReminder() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<keyof typeof TEST_RESULT | null>(null);

  const run = async () => {
    setBusy(true);
    setResult(null);
    try {
      await ensureNotificationPermission();
      setResult((await scheduleTestReminder()) ? 'set' : 'denied');
    } catch (error) {
      console.warn(`[doraemon] test reminder failed: ${String((error as Error)?.message ?? error)}`);
      setResult('failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        testID="test-reminder"
        variant="ghost"
        label="Test reminder (1 minute)"
        busy={busy}
        onPress={() => void run()}
      />
      {result === 'set' && (
        <AppText testID="test-reminder-status" variant="caption" accessibilityLiveRegion="polite">
          {TEST_RESULT.set}
        </AppText>
      )}
      {result !== null && result !== 'set' && (
        <Banner testID="test-reminder-status" flush>
          {TEST_RESULT[result]}
        </Banner>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { padding: space.xl, gap: space.lg },
  section: { gap: space.sm },
  off: { gap: space.sm },
});
