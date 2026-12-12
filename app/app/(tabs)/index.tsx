import { View } from 'react-native';

import { Placeholder } from '@/components/Placeholder';
import { QuickCapture } from '@/features/notes/QuickCapture';

export default function HomeScreen() {
  return (
    <View style={{ flex: 1 }}>
      <Placeholder title="Home" mascot="happy" tab />
      <QuickCapture />
    </View>
  );
}
