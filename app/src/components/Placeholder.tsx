import { Text, View } from 'react-native';

/** Stands in for a screen that a later task builds. */
export function Placeholder({ title }: { title: string }) {
  return (
    <View className="flex-1 items-center justify-center bg-white px-6">
      <Text className="text-base text-slate-500">{title} is coming soon.</Text>
    </View>
  );
}
