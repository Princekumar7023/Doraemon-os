/**
 * Whether Android lets the app show notifications, and asking it to. Nothing here throws: without
 * permission the app simply has no reminders.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

export const CHANNEL_ID = 'reminders-v2';
/** "Banner" reminders: in the notification shade, without sound or vibration. */
export const QUIET_CHANNEL_ID = 'reminders-quiet';
/** APK 1's channel, which did not vibrate. */
const OLD_CHANNEL_ID = 'reminders';
/** Set once the app has asked on its own, so that it never does again. */
const ASKED_KEY = 'notifications.asked';

/** `ask`: Android will still show its question. `blocked`: only the phone's settings can allow it. */
export type PermissionState = 'granted' | 'ask' | 'blocked';

const listeners = new Set<() => void>();

/**
 * Creating it again changes nothing. Android 13 shows no permission question without a channel.
 * Android also never lets a channel's vibration be changed afterwards, hence a new id rather than
 * an edit. No `sound` is given, which leaves the phone's default.
 */
export async function ensureChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Reminders',
    importance: Notifications.AndroidImportance.HIGH,
    enableVibrate: true,
  });
  // Only tidies the phone's settings screen, so a failure must not cost the reminder.
  await Notifications.deleteNotificationChannelAsync(OLD_CHANNEL_ID).catch(() => {});
}

/** Made only once a reminder needs it, so that it does not appear in settings before then. */
export async function ensureQuietChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(QUIET_CHANNEL_ID, {
    name: 'Quiet reminders (Banner)',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: null,
    enableVibrate: false,
  });
}

async function readState(): Promise<PermissionState | null> {
  try {
    const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    return granted ? 'granted' : canAskAgain ? 'ask' : 'blocked';
  } catch {
    return null;
  }
}

export async function hasNotificationPermission(): Promise<boolean> {
  return (await readState()) === 'granted';
}

/** Asks if Android still allows asking. True when notifications may be shown. */
export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    await ensureChannel();
    const now = await Notifications.getPermissionsAsync();
    if (now.granted) return true;
    if (!now.canAskAgain) return false;
    const { granted } = await Notifications.requestPermissionsAsync();
    listeners.forEach((listener) => listener());
    return granted;
  } catch {
    return false;
  }
}

let asking: Promise<void> | null = null;

/** The app's own question, after sign-in. Asked once ever; later only from Settings. */
export function askPermissionOnce(): Promise<void> {
  asking ??= (async () => {
    try {
      if ((await readState()) !== 'ask') return;
      if (await AsyncStorage.getItem(ASKED_KEY)) return;
      await AsyncStorage.setItem(ASKED_KEY, '1');
      await ensureNotificationPermission();
    } catch {
      // Settings still offers it.
    }
  })().finally(() => {
    asking = null;
  });
  return asking;
}

/**
 * A number that changes when the answer may have: after a question, and each time the app comes
 * back to the front (the user may have been in the phone's settings).
 */
export function useWake(): number {
  const [wake, setWake] = useState(0);
  useEffect(() => {
    const bump = () => setWake((n) => n + 1);
    listeners.add(bump);
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') bump();
    });
    return () => {
      listeners.delete(bump);
      app.remove();
    };
  }, []);
  return wake;
}

/** Null until it has been read, and if it cannot be. */
export function usePermissionState(): PermissionState | null {
  const wake = useWake();
  const [state, setState] = useState<PermissionState | null>(null);
  useEffect(() => {
    let live = true;
    void readState().then((next) => {
      if (live) setState(next);
    });
    return () => {
      live = false;
    };
  }, [wake]);
  return state;
}
