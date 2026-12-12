import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components/ui/TabBar';
import { color } from '@/theme/theme';

const TABS = [
  { name: 'index', title: 'Home' },
  { name: 'tasks', title: 'Tasks' },
  { name: 'money', title: 'Money' },
  { name: 'assistant', title: 'Assistant' },
  { name: 'more', title: 'More' },
] as const;

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.base } }}
      tabBar={(props) => <TabBar {...props} />}>
      {TABS.map(({ name, title }) => (
        <Tabs.Screen key={name} name={name} options={{ title }} />
      ))}
    </Tabs>
  );
}
