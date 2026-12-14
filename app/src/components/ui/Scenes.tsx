/**
 * Four original SVG landscapes, one for each part of the day. Flat shapes only (no gradients, no
 * animation, nothing loaded from anywhere), so they cost little and are safe under reduce-motion.
 * A screen shows at most one. Words over a scene go on the scrim (`SceneHeader`).
 */
import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import type { DayPart } from '@/theme/dayPart';
import { color, opacity, scene, size, space } from '@/theme/theme';

const WIDTH = 360;
const HEIGHT = 120;

type Layers = (typeof scene)[keyof typeof scene];

function Frame({ testID, layers, children }: PropsWithChildren<{ testID: string; layers: Layers }>) {
  return (
    <Svg
      testID={testID}
      width="100%"
      height="100%"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMax slice"
      accessible={false}
      importantForAccessibility="no-hide-descendants">
      <Rect x={0} y={0} width={WIDTH} height={HEIGHT} fill={layers.sky} />
      {children}
    </Svg>
  );
}

/** A pine: three stacked triangles on a short trunk, standing on `y`. */
function Pine({ x, y, tall, fill }: { x: number; y: number; tall: number; fill: string }) {
  const half = tall * 0.28;
  const tier = (top: number, spread: number) =>
    `M${x} ${y - tall * top}L${x + half * spread} ${y - tall * (top - 0.4)}L${x - half * spread} ${y - tall * (top - 0.4)}Z`;
  return (
    <G fill={fill}>
      <Path d={tier(1, 0.65)} />
      <Path d={tier(0.78, 0.85)} />
      <Path d={tier(0.55, 1)} />
      <Rect x={x - 1.5} y={y - tall * 0.16} width={3} height={tall * 0.16} />
    </G>
  );
}

const Far = ({ fill }: { fill: string }) => (
  <Path d="M0 92L48 54L84 80L132 40L178 82L214 62L262 92L306 50L360 86V120H0Z" fill={fill} />
);
const Near = ({ fill }: { fill: string }) => (
  <Path d="M0 104L60 82L110 98L170 76L236 102L292 84L360 104V120H0Z" fill={fill} />
);
const Ground = ({ fill }: { fill: string }) => (
  <>
    <Path d="M0 112C60 102 120 116 190 110C260 104 310 114 360 108V120H0Z" fill={fill} />
    <Pine x={24} y={114} tall={34} fill={fill} />
    <Pine x={42} y={115} tall={24} fill={fill} />
    <Pine x={318} y={112} tall={38} fill={fill} />
    <Pine x={338} y={112} tall={26} fill={fill} />
  </>
);

const Cloud = ({ x, y, fill }: { x: number; y: number; fill: string }) => (
  <G fill={fill}>
    <Ellipse cx={x} cy={y} rx={26} ry={7} />
    <Ellipse cx={x - 8} cy={y - 5} rx={13} ry={8} />
    <Ellipse cx={x + 10} cy={y - 3} rx={11} ry={6} />
  </G>
);

const STARS: [number, number, number][] = [
  [28, 22, 1.4], [66, 40, 1], [104, 16, 1.2], [150, 30, 0.9], [196, 12, 1.3],
  [232, 38, 1], [262, 20, 0.9], [334, 46, 1.2], [350, 14, 1],
];

export function SceneNight() {
  const layers = scene.night;
  return (
    <Frame testID="scene-night" layers={layers}>
      {STARS.map(([x, y, r]) => (
        <Circle key={`${x} ${y}`} cx={x} cy={y} r={r} fill={layers.speck} />
      ))}
      {/* A crescent: a disc with another of the sky's colour over part of it. */}
      <Circle cx={292} cy={30} r={16} fill={layers.glow} />
      <Circle cx={284} cy={25} r={14} fill={layers.sky} />
      <Far fill={layers.far} />
      <Near fill={layers.near} />
      <Ground fill={layers.front} />
    </Frame>
  );
}

export function SceneMorning() {
  const layers = scene.morning;
  return (
    <Frame testID="scene-morning" layers={layers}>
      <Circle cx={244} cy={72} r={24} fill={layers.glow} />
      <Cloud x={82} y={32} fill={layers.speck} />
      <Cloud x={310} y={24} fill={layers.speck} />
      <Far fill={layers.far} />
      <Near fill={layers.near} />
      <Ground fill={layers.front} />
    </Frame>
  );
}

export function SceneDay() {
  const layers = scene.day;
  return (
    <Frame testID="scene-day" layers={layers}>
      <Circle cx={280} cy={28} r={15} fill={layers.glow} />
      <Cloud x={70} y={30} fill={layers.speck} />
      <Cloud x={196} y={20} fill={layers.speck} />
      <Far fill={layers.far} />
      <Near fill={layers.near} />
      <Ground fill={layers.front} />
    </Frame>
  );
}

export function SceneEvening() {
  const layers = scene.evening;
  return (
    <Frame testID="scene-evening" layers={layers}>
      <Circle cx={96} cy={74} r={30} fill={layers.glow} />
      <Rect x={28} y={58} width={96} height={4} rx={2} fill={layers.speck} />
      <Rect x={72} y={68} width={120} height={4} rx={2} fill={layers.speck} />
      <Rect x={230} y={30} width={80} height={4} rx={2} fill={layers.speck} />
      <Far fill={layers.far} />
      <Near fill={layers.near} />
      <Ground fill={layers.front} />
    </Frame>
  );
}

const SCENES: Record<DayPart, () => React.JSX.Element> = {
  subah: SceneMorning,
  dopahar: SceneDay,
  shaam: SceneEvening,
  raat: SceneNight,
};

/** The head of a card: the hour's scene, with its title on a scrim along the bottom. */
export function SceneHeader({ part, children }: PropsWithChildren<{ part: DayPart }>) {
  const Scene = SCENES[part];
  return (
    <View style={styles.header}>
      <View style={StyleSheet.absoluteFill}>
        <Scene />
      </View>
      <View style={styles.band}>
        <View style={styles.scrim} />
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { minHeight: size.sceneHeight, justifyContent: 'flex-end', overflow: 'hidden' },
  band: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.xs },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: color.base, opacity: opacity.scrim },
});
