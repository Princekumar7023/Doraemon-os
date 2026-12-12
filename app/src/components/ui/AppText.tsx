import { Text, type TextProps } from 'react-native';

import { useTextStyle, type TextVariant } from '@/theme/fonts';
import { color, maxFontScale } from '@/theme/theme';

export type TextTone = 'text' | 'text2' | 'onYellow' | 'yellow' | 'pink' | 'blue' | 'green' | 'indigo';

type Props = TextProps & { variant?: TextVariant; tone?: TextTone };

/** All text in the app, so that size, face and colour always come from the theme. */
export function AppText({ variant = 'body', tone = 'text', style, ...props }: Props) {
  const font = useTextStyle(variant);
  const large = variant === 'hero' || variant === 'title';
  return (
    <Text
      maxFontSizeMultiplier={large ? maxFontScale.display : undefined}
      {...props}
      style={[font, { color: color[tone] }, style]}
    />
  );
}
