import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { todayIST } from './dates';

/**
 * Something read from the clock, read again each minute and when the app is resumed, so it changes
 * while a screen stays open. `read` must be the same function on every render.
 */
export function useClock<T extends string>(read: () => T): T {
  const [value, setValue] = useState<T>(read);

  useEffect(() => {
    const check = () => setValue(read());
    const timer = setInterval(check, 60_000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, [read]);

  return value;
}

const readToday = () => todayIST();

/** `todayIST()` that changes while a screen stays open past midnight or the app is resumed. */
export function useToday(): string {
  return useClock(readToday);
}
