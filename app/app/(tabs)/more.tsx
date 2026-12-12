import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text } from 'react-native';

import { MORE_SCREENS } from '@/lib/more-screens';

export default function MoreScreen() {
  const router = useRouter();
  return (
    <ScrollView className="flex-1 bg-white">
      {MORE_SCREENS.map(({ name, title, href }) => (
        <Pressable
          key={name}
          testID={`more-${title}`}
          accessibilityRole="button"
          onPress={() => router.push(href)}
          className="border-b border-slate-200 px-5 py-4 active:bg-slate-100">
          <Text className="text-base text-slate-900">{title}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
