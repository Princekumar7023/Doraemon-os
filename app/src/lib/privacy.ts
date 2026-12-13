/**
 * "Hide amounts": a switch kept on this phone only. Every place that shows money takes its words
 * from `useAmounts()`: `show` for what is seen and `say` for what a screen reader hears.
 *
 * Until the stored choice has been read, amounts are hidden, so that nothing flashes up.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { formatINR } from './dates';

export const HIDDEN_AMOUNT = '₹ ••••';
export const HIDDEN_SPOKEN = 'amount hidden';
const KEY = 'hide-amounts';

/** null until the stored choice has been read. */
let hidden: boolean | null = null;
const listeners = new Set<() => void>();

function set(value: boolean) {
  hidden = value;
  listeners.forEach((listener) => listener());
}

// A choice made while the read is still on its way wins over what it brings back.
const read = (value: boolean) => {
  if (hidden === null) set(value);
};
AsyncStorage.getItem(KEY).then(
  (stored) => read(stored === '1'),
  () => read(true),
);

export const amountsHidden = () => hidden ?? true;

export function setHideAmounts(value: boolean): void {
  set(value);
  // Not kept if the write fails; the screen still does what was asked.
  AsyncStorage.setItem(KEY, value ? '1' : '0').catch(() => {});
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

// "₹1,200", "Rs. 500", "INR 20,000", "₹2 lakh", "1,500 rupaye".
const FIGURE = String.raw`\d(?:[\d,]*\d)?(?:\.\d+)?(?:\s*(?:k|lakh|crore)\b)?`;
const IN_TEXT = new RegExp(
  String.raw`(?:₹|\bRs\.?|\bINR\b)\s*${FIGURE}|\b${FIGURE}\s*(?:rupees?|rupaye|rupay|\/-)`,
  'gi',
);

/** For free text the app did not write, such as an AI reply. */
export const maskAmounts = (text: string) => text.replace(IN_TEXT, HIDDEN_AMOUNT);

export function useAmounts() {
  const off = useSyncExternalStore(subscribe, amountsHidden);
  return {
    hidden: off,
    show: (amount: number) => (off ? HIDDEN_AMOUNT : formatINR(amount)),
    say: (amount: number) => (off ? HIDDEN_SPOKEN : formatINR(amount)),
    /** For free text: masked when hiding. */
    text: (words: string) => (off ? maskAmounts(words) : words),
    /** The screen reader label for masked words; undefined (read what is shown) otherwise. */
    spoken: (shown: string) => (off ? shown.replaceAll(HIDDEN_AMOUNT, HIDDEN_SPOKEN) : undefined),
  };
}
