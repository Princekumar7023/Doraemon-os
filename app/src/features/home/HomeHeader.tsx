/** The greeting and India's date, with search and notifications at the right. */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionSheet } from '@/components/ui/ActionSheet';
import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/IconButton';
import { BellIcon, CheckCircleIcon, MagnifyingGlassIcon, NoteIcon } from '@/components/ui/icons';
import { space } from '@/theme/theme';

export function HomeHeader({ title, date }: { title: string; date: string }) {
  const router = useRouter();
  const [searching, setSearching] = useState(false);

  return (
    <View style={styles.row}>
      <View style={styles.words}>
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
        <AppText variant="label" tone="text2">
          {date}
        </AppText>
      </View>
      <IconButton testID="home-search" icon={MagnifyingGlassIcon} label="Search" onPress={() => setSearching(true)} />
      <IconButton
        testID="home-bell"
        icon={BellIcon}
        label="Reminder settings"
        onPress={() => router.push('/more/settings')}
      />
      {searching && (
        <ActionSheet
          testID="home-search-sheet"
          title="Kya dhundna hai?"
          sections={[
            {
              actions: [
                { key: 'search-tasks', label: 'Kaam dhundo', icon: CheckCircleIcon, onPress: () => router.navigate('/tasks') },
                { key: 'search-notes', label: 'Notes dhundo', icon: NoteIcon, onPress: () => router.push('/more/notes') },
              ],
            },
          ]}
          onClose={() => setSearching(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  words: { flex: 1, paddingRight: space.sm },
});
