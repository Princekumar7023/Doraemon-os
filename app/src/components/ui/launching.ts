import { createContext } from 'react';

/** True while the app is still opening, behind or just after the splash. */
export const LaunchingContext = createContext(false);
