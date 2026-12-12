import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { todayIST } from './dates';

/** `todayIST()` that changes while a screen stays open past midnight or the app is resumed. */
export function useToday(): string {
  const [today, setToday] = useState(() => todayIST());

  useEffect(() => {
    const check = () => setToday(todayIST());
    const timer = setInterval(check, 60_000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, []);

  return today;
}
