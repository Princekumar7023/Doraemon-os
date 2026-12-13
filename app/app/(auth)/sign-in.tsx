import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Mascot } from '@/components/ui/Mascot';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { space } from '@/theme/theme';

/** What `signIn` reports, as it is shown. An unknown message is shown as it is. */
const HINGLISH: Record<string, string> = {
  'Invalid email or password': 'Email ya password galat hai.',
  'Cannot reach the server. Check your internet connection.':
    'Server tak nahi pahunch paaye. Internet check karo.',
  'Sign in failed. Please try again.': 'Sign in nahi hua. Phir try karo.',
};

export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    if (!email.trim() || !password) {
      setError('Email aur password dono likho.');
      return;
    }
    setError(null);
    setBusy(true);
    const result = await signIn(email, password);
    setError(result.error && (HINGLISH[result.error] ?? result.error));
    setBusy(false);
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <Mascot mood="happy" />
            <AppText variant="hero" accessibilityRole="header">
              Doraemon
            </AppText>
            <AppText variant="strong" tone="text2" style={styles.center}>
              Suraj ke saath, din ka hisaab.
            </AppText>
          </View>

          {!isSupabaseConfigured && (
            <View style={styles.banner}>
              <Banner>Is build mein server settings nahi hain. app/.env.example dekho.</Banner>
            </View>
          )}

          <Input
            accessibilityLabel="Email"
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
          />
          <Input
            accessibilityLabel="Password"
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="current-password"
            onSubmitEditing={submit}
          />

          {error && (
            <View style={styles.banner}>
              <Banner>{error}</Banner>
            </View>
          )}

          <Button
            testID="sign-in"
            label={busy ? 'Signing in…' : 'Sign in'}
            busy={busy}
            onPress={submit}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.md },
  brand: { alignItems: 'center', marginBottom: space.lg },
  center: { textAlign: 'center' },
  // Banner brings its own side margin, for lists; here the page already has one.
  banner: { marginHorizontal: -space.xl },
});
