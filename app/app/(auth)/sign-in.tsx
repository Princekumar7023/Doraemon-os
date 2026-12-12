import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput } from 'react-native';

import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';

const inputClass = 'mb-3 rounded-lg border border-slate-300 px-4 py-3 text-base text-slate-900';

export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setError(null);
    setBusy(true);
    const result = await signIn(email, password);
    setError(result.error);
    setBusy(false);
  }

  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1 bg-white">
      <ScrollView
        contentContainerClassName="flex-grow justify-center px-6"
        keyboardShouldPersistTaps="handled">
        <Text className="mb-8 text-center text-3xl font-bold text-slate-900">Doraemon</Text>

        {!isSupabaseConfigured && (
          <Text className="mb-4 text-center text-base text-red-600">
            This build has no server settings. See app/.env.example.
          </Text>
        )}

        <TextInput
          accessibilityLabel="Email"
          placeholder="Email"
          placeholderTextColor="#94a3b8"
          className={inputClass}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
        />
        <TextInput
          accessibilityLabel="Password"
          placeholder="Password"
          placeholderTextColor="#94a3b8"
          className={inputClass}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          onSubmitEditing={submit}
        />

        {error && (
          <Text accessibilityRole="alert" className="mb-3 text-base text-red-600">
            {error}
          </Text>
        )}

        <Pressable
          testID="sign-in"
          accessibilityRole="button"
          disabled={busy}
          onPress={submit}
          className={`items-center rounded-lg bg-blue-600 py-3 ${busy ? 'opacity-50' : ''}`}>
          <Text className="text-base font-semibold text-white">{busy ? 'Signing in…' : 'Sign in'}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
