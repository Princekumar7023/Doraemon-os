import { Stack } from 'expo-router';

import { MORE_SCREENS } from '@/lib/more-screens';

export default function MoreLayout() {
  return (
    <Stack>
      {MORE_SCREENS.map(({ name, title }) => (
        <Stack.Screen key={name} name={name} options={{ title }} />
      ))}
    </Stack>
  );
}
