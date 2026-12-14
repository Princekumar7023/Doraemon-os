/** Settings > Connections: Google (read-only Gmail and Calendar), its two switches and what leaves the phone. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { GoogleLogoIcon } from '@/components/ui/icons';
import { TintedCard } from '@/components/ui/TintedCard';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { color, size, space } from '@/theme/theme';

import { connectGoogle, disconnectGoogle, EXPIRED_TEXT, UNAVAILABLE_TEXT, useGoogle, type ConnectResult } from './connection';
import { useGooglePrefs, useSaveGooglePrefs } from './prefs';

const RESULT_TEXT: Partial<Record<ConnectResult, string>> = {
  cancelled: 'Google jodna cancel hua. Kuch nahi badla.',
  missing_scopes: 'Mail aur Calendar dono ki permission chahiye. Dobara jodo aur dono allow karo.',
  failed: 'Google se jud nahi paaye. Net check karke phir try karo.',
};

export function ConnectionsSection() {
  const google = useGoogle();
  const prefs = useGooglePrefs();
  const save = useSaveGooglePrefs();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ConnectResult | null>(null);

  const connect = async () => {
    setBusy(true);
    setResult(null);
    try {
      setResult(await connectGoogle());
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    setResult(null);
    try {
      await disconnectGoogle();
    } finally {
      setBusy(false);
    }
  };

  const connected = google.status === 'connected';
  const message = result ? RESULT_TEXT[result] : undefined;

  return (
    <TintedCard tone="news">
      <AppText variant="heading" accessibilityRole="header">
        Connections
      </AppText>
      <View style={styles.line}>
        <GoogleLogoIcon size={size.icon} color={color.text2} />
        <View style={styles.flex}>
          <AppText variant="strong">Google (sirf padhna)</AppText>
          <AppText testID="google-status" variant="label" tone="text2">
            {connected
              ? `Juda hai${google.email ? `: ${google.email}` : ''}`
              : google.status === 'expired'
                ? 'Connection expire ho gaya'
                : 'Juda nahi hai'}
          </AppText>
        </View>
      </View>

      {google.status === 'unavailable' && (
        <Banner testID="google-unavailable" tone="warning" flush alert={false}>
          {UNAVAILABLE_TEXT}
        </Banner>
      )}
      {google.status === 'expired' && (
        <Banner testID="google-expired" tone="warning" flush alert={false}>
          {EXPIRED_TEXT}
        </Banner>
      )}
      {message && (
        <Banner testID="google-result" flush>
          {message}
        </Banner>
      )}

      {connected ? (
        <Button testID="google-disconnect" variant="ghost" label="Disconnect Google" busy={busy} onPress={() => void disconnect()} />
      ) : (
        <Button
          testID="google-connect"
          variant="ghost"
          label={google.status === 'expired' ? 'Google se dobara jodo' : 'Connect Google'}
          busy={busy}
          disabled={google.status === 'unavailable'}
          onPress={() => void connect()}
        />
      )}

      {prefs.data && (
        <>
          <ToggleRow
            testID="google-mail"
            label="Mail se suggestions"
            hint="Pichhle 3 din ke mails se kaam ke cards. Har 30 minute mein ek baar."
            value={prefs.data.mailSuggestions}
            onChange={(on) => save.mutate({ mailSuggestions: on })}
          />
          <ToggleRow
            testID="google-calendar"
            label="Calendar briefing mein"
            hint="Aaj aur kal ke events briefing mein; clash check aur Aage ke events bhi."
            value={prefs.data.calendarBriefing}
            onChange={(on) => save.mutate({ calendarBriefing: on })}
          />
        </>
      )}

      <AppText testID="google-privacy" variant="caption" tone="text2">
        Phone se bahar kya jaata hai: har mail ka subject, sender aur 300 character ka snippet AI ko,
        cards banane ke liye. Poora mail kabhi nahi; OTP, bank, card, payment aur password wale mail
        kabhi nahi. Calendar ke aaj aur kal ke event titles briefing ke liye. Google ka token sirf
        phone ki memory mein rehta hai.
      </AppText>
    </TintedCard>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: size.touch },
  flex: { flex: 1 },
});
