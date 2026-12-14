/** The "⋮" and long-press choices, in a sheet from the bottom. */
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, opacity, radius, size, space, stroke } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { AppText } from './AppText';
import { Badge } from './Badge';
import { CheckIcon, type Icon } from './icons';
import { Press } from './Press';

export type SheetAction = {
  /** Also its test id. */
  key: string;
  label: string;
  onPress: () => void;
  icon?: Icon;
  /** Set on a group where exactly one is chosen, such as the sort order: true marks it. */
  selected?: boolean;
  /** How many are behind it; nothing is shown at 0. */
  count?: number;
};

export type SheetSection = { title?: string; actions: SheetAction[] };

type Props = {
  testID: string;
  title?: string;
  sections: SheetSection[];
  /** The Android back button, the dimmed page, and any choice. */
  onClose: () => void;
};

export function ActionSheet({ testID, title, sections, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const moving = useMotion();
  return (
    <Modal
      testID={testID}
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={moving ? 'fade' : 'none'}
      onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable
          testID={`${testID}-scrim`}
          accessibilityRole="button"
          accessibilityLabel="Band karo"
          onPress={onClose}
          style={styles.scrim}>
          <View style={styles.dim} />
        </Pressable>
        {/* The Modal keeps a screen reader in here; the dimmed page stays reachable to close it. */}
        <View style={[styles.panel, { paddingBottom: space.md + insets.bottom }]}>
          {title !== undefined && (
            <AppText variant="heading" accessibilityRole="header" numberOfLines={2} style={styles.title}>
              {title}
            </AppText>
          )}
          {/* Scrolls when large text makes the choices taller than the sheet. */}
          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
            {sections.map((section, index) => (
              <View
                key={section.title ?? index}
                accessibilityRole={section.actions.some((one) => one.selected !== undefined) ? 'radiogroup' : undefined}
                style={index > 0 && styles.section}>
                {section.title !== undefined && (
                  <AppText variant="label" tone="text2" style={styles.sectionTitle}>
                    {section.title}
                  </AppText>
                )}
                {section.actions.map((action) => (
                  <Line key={action.key} action={action} onClose={onClose} />
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Line({ action, onClose }: { action: SheetAction; onClose: () => void }) {
  const { key, label, icon: IconShape, selected, count, onPress } = action;
  const radio = selected !== undefined;
  const counted = count !== undefined && count > 0;
  return (
    <Press
      testID={key}
      accessibilityRole={radio ? 'radio' : 'button'}
      accessibilityState={radio ? { selected, checked: selected } : undefined}
      accessibilityLabel={counted ? `${label}, ${count}` : label}
      // Closed first, so that a choice which opens another sheet is not closed with this one.
      onPress={() => {
        onClose();
        onPress();
      }}
      style={styles.line}>
      {radio ? (
        <View style={styles.mark}>
          {selected && <CheckIcon size={size.icon} color={color.text} weight="bold" />}
        </View>
      ) : (
        IconShape && <IconShape size={size.icon} color={color.text2} />
      )}
      <AppText variant={selected ? 'strong' : 'body'} style={styles.label}>
        {label}
      </AppText>
      {counted && (
        <View>
          <Badge testID={`${key}-count`} label={count > 99 ? '99+' : String(count)} />
        </View>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  dim: { flex: 1, backgroundColor: color.base, opacity: opacity.scrim },
  panel: {
    maxHeight: '80%',
    paddingTop: space.md,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderWidth: stroke.divider,
    borderColor: color.border,
    backgroundColor: color.base,
  },
  title: { paddingHorizontal: space.xl, paddingBottom: space.sm },
  scroll: { flexGrow: 0 },
  section: { borderTopWidth: stroke.divider, borderTopColor: color.border, marginTop: space.sm, paddingTop: space.sm },
  sectionTitle: { paddingHorizontal: space.xl, paddingBottom: space.xs },
  line: {
    minHeight: size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
  },
  mark: { width: size.icon },
  label: { flex: 1 },
});
