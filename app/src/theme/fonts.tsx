import { Hind_400Regular } from '@expo-google-fonts/hind/400Regular';
import { Hind_500Medium } from '@expo-google-fonts/hind/500Medium';
import { Hind_600SemiBold } from '@expo-google-fonts/hind/600SemiBold';
import { Hind_700Bold } from '@expo-google-fonts/hind/700Bold';
import { RozhaOne_400Regular } from '@expo-google-fonts/rozha-one/400Regular';
import { useFonts } from 'expo-font';
import { createContext, use, type PropsWithChildren } from 'react';
import type { TextStyle } from 'react-native';

import { type } from './theme';

/** `settled` is true once loading is over, whether it worked or not. */
type FontsStatus = { loaded: boolean; settled: boolean };

const FontsContext = createContext<FontsStatus>({ loaded: false, settled: false });

/**
 * Loads Rozha One and Hind. Text never waits for them: it draws in the system font and switches
 * over when they arrive. Only the launch gate waits, and not for long.
 */
export function FontsProvider({ children }: PropsWithChildren) {
  const [loaded, error] = useFonts({
    RozhaOne_400Regular,
    Hind_400Regular,
    Hind_500Medium,
    Hind_600SemiBold,
    Hind_700Bold,
  });
  return (
    <FontsContext value={{ loaded, settled: loaded || error != null }}>{children}</FontsContext>
  );
}

export const useFontsStatus = () => use(FontsContext);

export type TextVariant = keyof typeof type;

/** The style of one of the theme's text sizes, in the brand face once it has loaded. */
export function useTextStyle(variant: TextVariant): TextStyle {
  const { loaded } = useFontsStatus();
  const { fontSize, lineHeight, family, weight } = type[variant];
  // A custom Android font must not be given a fontWeight as well, or it falls back.
  return loaded
    ? { fontSize, lineHeight, fontFamily: family }
    : { fontSize, lineHeight, fontWeight: weight };
}
