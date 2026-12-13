import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { v2 } from '@/theme/theme';

type Props = { spread?: number };

/**
 * The soft gold glow, drawn behind its parent (which must not clip). Pilot only, and only for the
 * orb and the one main button showing: Send while there is text, or the Confirm of the first open
 * proposal. A plain SVG, so it looks the same on every Android version and costs no shadow pass.
 */
export function Glow({ spread = v2.size.glowSpread }: Props) {
  const id = `glow${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { top: -spread, right: -spread, bottom: -spread, left: -spread }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0.55" stopColor={v2.color.gold} stopOpacity={v2.glowOpacity} />
            <Stop offset="1" stopColor={v2.color.gold} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx="50%" cy="50%" rx="50%" ry="50%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ box: { position: 'absolute' } });
