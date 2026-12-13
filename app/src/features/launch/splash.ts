import { isRunningInExpoGo } from 'expo';
import * as SplashScreen from 'expo-splash-screen';

// Nothing here may throw: a splash that cannot be styled must still come down.

/**
 * Keeps the native splash up until `hideSplash`, and has it go without a fade of its own: the app
 * fades its copy instead. Call it before the first render.
 */
export function holdSplash() {
  SplashScreen.preventAutoHideAsync().catch(() => {});
  // Expo Go cannot change its splash, and warns when asked to.
  if (isRunningInExpoGo()) return;
  try {
    SplashScreen.setOptions({ duration: 0, fade: false });
  } catch {}
}

export function hideSplash() {
  try {
    SplashScreen.hide();
  } catch {}
}
