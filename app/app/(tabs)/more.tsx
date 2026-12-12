import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  BookOpenIcon,
  CaretRightIcon,
  DropIcon,
  EnvelopeSimpleIcon,
  GearSixIcon,
  NewspaperIcon,
  NoteIcon,
  RepeatIcon,
  TimerIcon,
  type Icon,
} from '@/components/ui/icons';
import { Row } from '@/components/ui/Row';
import { Screen } from '@/components/ui/Screen';
import { MORE_SCREENS } from '@/lib/more-screens';
import { color, size, space } from '@/theme/theme';

const ICONS: Record<(typeof MORE_SCREENS)[number]['name'], Icon> = {
  notes: NoteIcon,
  health: DropIcon,
  habits: RepeatIcon,
  focus: TimerIcon,
  learn: BookOpenIcon,
  news: NewspaperIcon,
  mail: EnvelopeSimpleIcon,
  settings: GearSixIcon,
};

export default function MoreScreen() {
  const router = useRouter();
  return (
    <Screen title="More">
      <ScrollView contentContainerStyle={styles.list}>
        {MORE_SCREENS.map(({ name, title, href }) => {
          const IconShape = ICONS[name];
          return (
            <Row key={name} testID={`more-${title}`} onPress={() => router.push(href)}>
              <IconShape size={size.icon} color={color.text2} />
              <AppText variant="strong" style={styles.title}>
                {title}
              </AppText>
              <CaretRightIcon size={size.iconSmall} color={color.text2} />
            </Row>
          );
        })}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: space.xl },
  title: { flex: 1 },
});
