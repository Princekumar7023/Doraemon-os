import { View } from 'react-native';

import { Placeholder } from '@/components/Placeholder';
import { QuickCapture } from '@/features/notes/QuickCapture';

export default function HomeScreen() {
  return (
    <View className="flex-1">
      <Placeholder title="Home" />
      <QuickCapture />
    </View>
  );
}
