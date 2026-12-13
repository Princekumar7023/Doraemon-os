/** Hide amounts: the masking itself, and that it is kept on the phone. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';

import { HIDDEN_AMOUNT, HIDDEN_SPOKEN, maskAmounts, setHideAmounts, useAmounts } from '@/lib/privacy';

const KEY = 'hide-amounts';

afterEach(async () => {
  await act(async () => setHideAmounts(false));
  await AsyncStorage.clear();
});

it('shows rupees until told to hide them', async () => {
  const { result } = await renderHook(() => useAmounts());
  expect(result.current.hidden).toBe(false);
  expect(result.current.show(123456.5)).toBe('₹1,23,456.50');
  expect(result.current.say(120)).toBe('₹120');
});

it('masks what is seen and says "amount hidden" to a screen reader', async () => {
  const { result } = await renderHook(() => useAmounts());
  await act(async () => setHideAmounts(true));

  expect(result.current.show(123456)).toBe(HIDDEN_AMOUNT);
  expect(result.current.say(123456)).toBe(HIDDEN_SPOKEN);
  expect(HIDDEN_AMOUNT).toBe('₹ ••••');
  expect(HIDDEN_SPOKEN).toBe('amount hidden');
});

it('keeps the choice on the phone', async () => {
  await act(async () => setHideAmounts(true));
  expect(await AsyncStorage.getItem(KEY)).toBe('1');
  await act(async () => setHideAmounts(false));
  expect(await AsyncStorage.getItem(KEY)).toBe('0');
});

it('reads the stored choice when the app starts, and hides until it has', async () => {
  await AsyncStorage.setItem(KEY, '0');
  let fresh!: typeof import('@/lib/privacy');
  jest.isolateModules(() => {
    fresh = require('@/lib/privacy');
  });
  // Not read yet: nothing may flash up.
  expect(fresh.amountsHidden()).toBe(true);
  await act(async () => void (await new Promise((resolve) => setImmediate(resolve))));
  expect(fresh.amountsHidden()).toBe(false);
});

it.each([
  ['Aaj ₹1,200 aur kal ₹45.50 gaye', 'Aaj ₹ •••• aur kal ₹ •••• gaye'],
  ['Rs. 500 ka chai, INR 20,000 kiraya', '₹ •••• ka chai, ₹ •••• kiraya'],
  ['lagbhag 1,500 rupaye bache', 'lagbhag ₹ •••• bache'],
  ['₹2 lakh ka goal', '₹ •••• ka goal'],
  ['500 ml paani aur 3 kaam', '500 ml paani aur 3 kaam'],
])('masks the amounts in %p', (text, masked) => {
  expect(maskAmounts(text)).toBe(masked);
});
