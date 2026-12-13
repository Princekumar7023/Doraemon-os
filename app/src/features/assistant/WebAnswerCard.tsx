/** A web answer, set apart from the chat: where it came from, the answer, and links to open. */
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ArrowSquareOutIcon, GlobeIcon, WarningCircleIcon } from '@/components/ui/icons';
import { Press } from '@/components/ui/Press';
import { TileEnter } from '@/features/home/TileEnter';
import { color, radius, size, space, stroke } from '@/theme/theme';

import type { WebAnswer } from './web';

const FAILED = 'Web search nahi ho paaya';
const NO_FACTS = 'isliye pakki jaankari nahi de sakta.';
const CAPPED = 'Is mahine ki web search limit poori ho gayi, isliye maine web nahi dekha.';

const TITLES = { ok: 'Web se', capped: 'Bina web search', failed: 'Web search fail hui' } as const;

export function WebAnswerCard({ web }: { web: WebAnswer }) {
  const [broken, setBroken] = useState(false);
  const IconShape = web.status === 'ok' ? GlobeIcon : WarningCircleIcon;

  const open = (url: string) => {
    setBroken(false);
    Linking.openURL(url).catch(() => setBroken(true));
  };

  return (
    <View testID="web-card" style={styles.card}>
      <View style={styles.label}>
        <IconShape size={size.iconSmall} color={color.text} />
        <AppText variant="label" style={styles.shrink}>
          {TITLES[web.status]}
        </AppText>
      </View>

      {web.status === 'failed' && (
        <AppText>
          {web.problem ? `${web.problem} Jawab nahi mila, ${NO_FACTS}` : `${FAILED}, ${NO_FACTS} Thodi der baad phir poochho.`}
        </AppText>
      )}
      {web.status === 'capped' && (
        <AppText variant="label" tone="text2">
          {CAPPED}
        </AppText>
      )}
      {web.answer !== '' && <AppText selectable>{web.answer}</AppText>}

      {web.sources.length > 0 && (
        <View style={styles.sources}>
          {web.sources.map((source, index) => (
            <TileEnter key={source.url} index={index}>
              <Press
                testID={`web-source-${index}`}
                accessibilityRole="link"
                accessibilityLabel={`Source kholo: ${source.name}`}
                onPress={() => open(source.url)}>
                <View testID={`web-source-face-${index}`} style={styles.chip}>
                  <AppText variant="label" style={styles.shrink}>
                    {source.name}
                  </AppText>
                  <ArrowSquareOutIcon size={size.iconSmall} color={color.text2} />
                </View>
              </Press>
            </TileEnter>
          ))}
        </View>
      )}
      {broken && (
        <AppText variant="caption" tone="text2" accessibilityLiveRegion="polite">
          Link nahi khula.
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.card,
    borderWidth: stroke.divider,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  label: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  shrink: { flexShrink: 1 },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: stroke.control,
    borderColor: color.edge,
    backgroundColor: color.raised,
  },
});
