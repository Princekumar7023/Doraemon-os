import { StyleSheet, View } from 'react-native';

import {
  CalendarBlankIcon,
  EnvelopeSimpleIcon,
  ShareNetworkIcon,
  type Icon,
} from '@/components/ui/icons';
import { color, radius, size, tile } from '@/theme/theme';

import type { SourceKind } from './validators';

/** Mail and share are slate; calendar keeps the blue of tasks and time. */
export const SOURCE_LOOK: Record<SourceKind, { icon: Icon; tone: 'slate' | 'blue'; label: string }> = {
  mail: { icon: EnvelopeSimpleIcon, tone: 'slate', label: 'Mail' },
  share: { icon: ShareNetworkIcon, tone: 'slate', label: 'Share' },
  calendar: { icon: CalendarBlankIcon, tone: 'blue', label: 'Calendar' },
};

/** The small square that says where a suggestion came from. */
export function SourceTile({ kind }: { kind: SourceKind }) {
  const look = SOURCE_LOOK[kind];
  return (
    <View style={[styles.tile, { backgroundColor: tile[look.tone] }]} accessibilityLabel={look.label}>
      <look.icon size={size.icon} color={color[look.tone]} weight="bold" />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: size.sourceTile,
    height: size.sourceTile,
    borderRadius: radius.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
