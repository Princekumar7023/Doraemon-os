import { createContext, use } from 'react';

import { color } from '@/theme/theme';

/** What controls are sitting on: `top` inside sheets, `base` everywhere else. */
export const SurfaceContext = createContext<'base' | 'top'>('base');

/** The outline colour that reads on the current surface. */
export function useEdge(): string {
  return use(SurfaceContext) === 'top' ? color.edgeOnTop : color.edge;
}
