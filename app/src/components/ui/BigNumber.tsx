import { useEffect, useRef, useState } from 'react';
import type { TextStyle, StyleProp } from 'react-native';

import type { TextVariant } from '@/theme/fonts';
import { motion } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { AppText, type TextTone } from './AppText';

type Props = {
  /** undefined while unknown; `format` decides what that looks like. */
  value: number | undefined;
  format: (value: number) => string;
  /** What a screen reader hears, when that is not what is shown. */
  say?: (value: number) => string;
  tone?: TextTone;
  variant?: TextVariant;
  style?: StyleProp<TextStyle>;
  /** Count up only the first time; later figures appear as they are. */
  once?: boolean;
  maxFontSizeMultiplier?: number;
};

/**
 * A large number that counts to its new value. The count runs on the JavaScript side (only this
 * text redraws); it is skipped under reduce-motion and in tests.
 */
export function BigNumber({ value, format, say, tone, variant = 'hero', style, once, maxFontSizeMultiplier }: Props) {
  const moving = useMotion();
  const target = value ?? Number.NaN;
  // The figure the count has reached. It stays put while the value is unknown, so it is always a
  // real number to count on from.
  const [shown, setShown] = useState(0);
  const last = useRef(0);
  // Set when a `once` number has had its count.
  const [counted, setCounted] = useState(false);
  const still = Boolean(once) && counted;

  useEffect(() => {
    const from = last.current;
    if (!moving || still || !Number.isFinite(target) || from === target) return;
    let frame = 0;
    const started = Date.now();
    const step = () => {
      const t = Math.min(1, (Date.now() - started) / motion.countUpMs);
      // Fast at first, settling at the end.
      const at = t < 1 ? from + (target - from) * (1 - (1 - t) ** 3) : target;
      last.current = at;
      // A whole figure counts in whole steps, so that paise do not flicker past on the way.
      setShown(Number.isInteger(target) ? Math.round(at) : at);
      if (t < 1) frame = requestAnimationFrame(step);
      else if (once) setCounted(true);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [moving, once, still, target]);

  const counting = moving && !still && Number.isFinite(target);

  return (
    <AppText
      variant={variant}
      tone={tone}
      numberOfLines={1}
      adjustsFontSizeToFit
      {...(maxFontSizeMultiplier !== undefined && { maxFontSizeMultiplier })}
      // Screen readers get the real figure, not one that is still counting.
      accessibilityLabel={(say ?? format)(target)}
      style={style}>
      {format(counting ? shown : target)}
    </AppText>
  );
}
