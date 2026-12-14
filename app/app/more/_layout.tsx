import { Stack } from 'expo-router';

import { HEALTH_SCREENS, MORE_SCREENS } from '@/lib/more-screens';
import { useTextStyle } from '@/theme/fonts';
import { color } from '@/theme/theme';

export default function MoreLayout() {
  const { fontFamily, fontSize, fontWeight } = useTextStyle('heading');
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: color.base },
        headerTintColor: color.text,
        headerShadowVisible: false,
        headerTitleStyle: {
          fontFamily,
          fontSize,
          fontWeight: fontWeight as '700' | undefined,
        },
        contentStyle: { backgroundColor: color.base },
        animation: 'fade',
      }}>
      {[...MORE_SCREENS, ...HEALTH_SCREENS].map(({ name, title }) => (
        // Notes draws its own header, with the "⋮" menu on the right.
        <Stack.Screen key={name} name={name} options={{ title, headerShown: name !== 'notes' }} />
      ))}
    </Stack>
  );
}
