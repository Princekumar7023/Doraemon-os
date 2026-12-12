import { Tabs } from 'expo-router/js-tabs';
import { SymbolView } from 'expo-symbols';

const TABS = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'tasks', title: 'Tasks', icon: 'checklist' },
  { name: 'money', title: 'Money', icon: 'payments' },
  { name: 'assistant', title: 'Assistant', icon: 'chat' },
  { name: 'more', title: 'More', icon: 'more_horiz' },
] as const;

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: '#2563eb' }}>
      {TABS.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarButtonTestID: `tab-${title}`,
            tabBarIcon: ({ color, size }) => (
              <SymbolView name={{ android: icon }} tintColor={color} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
