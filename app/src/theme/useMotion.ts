import { useReducedMotion } from 'react-native-reanimated';

import { motion } from './theme';

/** False under Jest and when the phone asks to reduce motion. */
export function useMotion(): boolean {
  const reduced = useReducedMotion();
  return motion.enabled && !reduced;
}
