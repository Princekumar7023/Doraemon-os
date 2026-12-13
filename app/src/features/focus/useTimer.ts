/** The running timer as the screen sees it, and what can be done to it. */
import { uuid } from 'expo';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { tick as haptic } from '@/components/ui/Press';
import { ensureNotificationPermission } from '@/features/notifications/permissions';
import { cancelFocusEnd, inBackground, scheduleFocusEnd } from '@/features/notifications/schedule';
import { useAuth } from '@/lib/auth';

import { isOver, leftOf, pauseTimer, resumeTimer, startTimer, type Timer } from './logic';
import { useFinish } from './queries';
import { loadTimer, pendingCount, saveTimer, subscribe } from './store';

const AWAKE = 'focus';
/** Often enough that the seconds never seem to skip. */
const EVERY_MS = 250;

export function useTimer() {
  const userId = useAuth().session?.user.id;
  const finish = useFinish();
  // undefined while the phone's copy is being read.
  const [timer, setTimer] = useState<Timer | null | undefined>(undefined);
  const [waiting, setWaiting] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    const read = () =>
      void Promise.all([loadTimer(), pendingCount()]).then(([stored, pending]) => {
        if (!live) return;
        setNow(Date.now());
        setTimer(stored);
        setWaiting(pending);
      });
    read();
    const stop = subscribe(read);
    return () => {
      live = false;
      stop();
    };
  }, []);

  const running = Boolean(timer && timer.endsAt !== null);
  const over = timer ? isOver(timer, now) : false;

  useEffect(() => {
    if (!running) return;
    const update = () => setNow(Date.now());
    const interval = setInterval(update, EVERY_MS);
    const listener = AppState.addEventListener('change', update);
    return () => {
      clearInterval(interval);
      listener.remove();
    };
  }, [running]);

  // The screen stays on only while the time is running.
  useEffect(() => {
    if (!running || over) return;
    void activateKeepAwakeAsync(AWAKE).catch(() => {});
    return () => void deactivateKeepAwake(AWAKE)?.catch(() => {});
  }, [running, over]);

  useEffect(() => {
    if (!over) return;
    haptic();
    void finish().catch(() => {});
  }, [over, finish]);

  const apply = (next: Timer | null) => {
    setNow(Date.now());
    setTimer(next);
    void saveTimer(next);
    const endsAt = next?.endsAt;
    // The end is announced by Android, so it comes even if the app is closed.
    inBackground(async () => {
      if (!endsAt) return cancelFocusEnd();
      await ensureNotificationPermission();
      await scheduleFocusEnd(new Date(endsAt));
    });
  };

  return {
    timer,
    waiting,
    left: timer ? leftOf(timer, now) : 0,
    start: (minutes: number, taskId: string | null) => {
      if (!userId || timer) return;
      haptic();
      apply(startTimer({ userId, id: uuid.v4(), minutes, taskId }, Date.now()));
    },
    pause: () => {
      // Time that is already up is a finished session, not a pause.
      if (timer && !isOver(timer, Date.now())) apply(pauseTimer(timer, Date.now()));
    },
    resume: () => {
      if (timer) apply(resumeTimer(timer, Date.now()));
    },
    /** Throws the session away. */
    stop: () => apply(null),
  };
}
