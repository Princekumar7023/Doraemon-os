/**
 * The app's own lock on a note: the phone's fingerprint or PIN is asked for before it is opened.
 * It hides the text in this app only; it does not encrypt it.
 */
import * as LocalAuthentication from 'expo-local-authentication';

export type Unlock = 'ok' | 'no-lock' | 'cancelled' | 'failed';

export const UNLOCK_PROBLEM: Record<Exclude<Unlock, 'ok'>, string> = {
  'no-lock': 'Phone mein screen lock (PIN ya fingerprint) lagao, tabhi locked note khulega.',
  cancelled: 'Note band hi raha.',
  failed: 'Pehchaan nahi ho payi. Phir try karo.',
};

let asking = 0;

/** True while the phone's prompt is up: it can send the app to the background for a moment. */
export const isUnlocking = () => asking > 0;

/** Anything but a clear yes from the phone keeps the note closed. */
export async function unlock(reason: string): Promise<Unlock> {
  asking += 1;
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if (level === LocalAuthentication.SecurityLevel.NONE) return 'no-lock';
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      cancelLabel: 'Cancel',
    });
    if (result.success === true) return 'ok';
    return result.error === 'user_cancel' || result.error === 'system_cancel' || result.error === 'app_cancel'
      ? 'cancelled'
      : 'failed';
  } catch {
    return 'failed';
  } finally {
    asking -= 1;
  }
}
