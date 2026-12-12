import { Image, type ImageSourcePropType } from 'react-native';

import { size as sizes } from '@/theme/theme';

export type Mood = 'happy' | 'thinking' | 'sleepy' | 'celebrating';

/**
 * Each require sits directly inside its own `try`: that is what lets Metro build the app when a
 * picture is missing. Do not fold these into a helper.
 */
function sources(): Record<Mood, ImageSourcePropType | null> {
  const found: Record<Mood, ImageSourcePropType | null> = {
    happy: null,
    thinking: null,
    sleepy: null,
    celebrating: null,
  };
  try {
    found.happy = require('../../../assets/mascot/happy.png');
  } catch {}
  try {
    found.thinking = require('../../../assets/mascot/thinking.png');
  } catch {}
  try {
    found.sleepy = require('../../../assets/mascot/sleepy.png');
  } catch {}
  try {
    found.celebrating = require('../../../assets/mascot/celebrating.png');
  } catch {}
  return found;
}

const SOURCES = sources();

/** The robot. One per screen, never in the tab bar. Nothing at all if its picture is missing. */
export function Mascot({ mood, size = sizes.mascot }: { mood: Mood; size?: number }) {
  const source = SOURCES[mood];
  if (!source) return null;
  return (
    <Image
      testID={`mascot-${mood}`}
      source={source}
      // Decoration: the words beside it carry the meaning.
      accessible={false}
      importantForAccessibility="no"
      fadeDuration={0}
      resizeMethod="resize"
      style={{ width: size, height: size }}
    />
  );
}
