import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { color, glow } from '@/theme/theme';

type Props = { spread?: number };

/**
 * The soft gold glow, drawn behind its parent (which must not clip). Only for the orb and the one
 * main button showing. A plain SVG, so it looks the same on every Android version and costs no
 * shadow pass.
 */
export function Glow({ spread = glow.spread }: Props) {
  const id = `glow${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View
      testID="glow"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { top: -spread, right: -spread, bottom: -spread, left: -spread }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0.55" stopColor={color.gold} stopOpacity={glow.opacity} />
            <Stop offset="1" stopColor={color.gold} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx="50%" cy="50%" rx="50%" ry="50%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ box: { position: 'absolute' } });
