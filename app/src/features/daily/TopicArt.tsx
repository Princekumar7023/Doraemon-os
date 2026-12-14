/**
 * An original drawing for a learning topic: rings, dots and lines around the topic's icon. Flat and
 * still; no photos and nothing loaded from anywhere.
 */
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { Icon } from '@/components/ui/icons';
import { radius, semantic, size, tint } from '@/theme/theme';

const WIDTH = 320;
const HEIGHT = 120;
const DOTS: [number, number, number][] = [
  [30, 30, 4], [62, 86, 6], [96, 22, 3], [232, 94, 4], [262, 34, 7], [296, 78, 3],
];

export function TopicArt({ icon: IconShape, testID }: { icon: Icon; testID?: string }) {
  const ink = semantic.learn;
  return (
    <View testID={testID} style={styles.box} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMid slice">
        <Rect x={0} y={0} width={WIDTH} height={HEIGHT} fill={tint.learn.fill} />
        <Path d="M0 96C60 62 100 118 160 92S260 62 320 88" stroke={tint.learn.border} strokeWidth={3} fill="none" />
        <Path d="M0 40C70 66 120 8 190 30S280 52 320 24" stroke={tint.learn.border} strokeWidth={2} fill="none" />
        <Circle cx={WIDTH / 2} cy={HEIGHT / 2} r={46} fill="none" stroke={tint.learn.border} strokeWidth={2} />
        <Circle cx={WIDTH / 2} cy={HEIGHT / 2} r={34} fill={tint.learn.fill} stroke={ink} strokeWidth={1.5} />
        {DOTS.map(([x, y, r]) => (
          <Circle key={`${x} ${y}`} cx={x} cy={y} r={r} fill={ink} opacity={0.5} />
        ))}
      </Svg>
      <View style={styles.middle}>
        <IconShape size={size.topicIcon} color={ink} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: size.topicArt, borderRadius: radius.input, overflow: 'hidden' },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
