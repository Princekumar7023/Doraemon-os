import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { BigNumber } from '@/components/ui/BigNumber';
import { Screen } from '@/components/ui/Screen';
import { formatINR } from '@/lib/dates';

// The other tests run with motion off. These run it on, the way a phone does.
jest.mock('@/theme/useMotion', () => ({ useMotion: () => true }));

// A first screen as the phone delivers it: not yet reported as focused, and no focus event.
jest.mock('expo-router', () => ({ useIsFocused: () => false, useFocusEffect: () => {} }));

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

// The stock mock forgets shared values on every render; a phone keeps them, so keep them here.
jest.mock('react-native-reanimated', () => {
  const mock = jest.requireActual('react-native-reanimated/mock');
  const { useState } = jest.requireActual('react');
  return {
    __esModule: true,
    ...mock,
    useSharedValue: (init: unknown) => useState(() => mock.useSharedValue(init))[0],
  };
});

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const countUp = () => act(() => jest.advanceTimersByTime(2000));

describe('BigNumber with motion on', () => {
  it('reaches a figure that arrives after loading', async () => {
    await render(<BigNumber value={undefined} format={formatINR} />);
    expect(screen.getByText('₹—')).toBeOnTheScreen();

    await screen.rerender(<BigNumber value={2570} format={formatINR} />);
    await countUp();
    expect(screen.getByText('₹2,570.00')).toBeOnTheScreen();
  });

  it('follows every later change, including through another load', async () => {
    await render(<BigNumber value={2570} format={formatINR} />);
    await countUp();
    expect(screen.getByText('₹2,570.00')).toBeOnTheScreen();

    await screen.rerender(<BigNumber value={undefined} format={formatINR} />);
    await screen.rerender(<BigNumber value={120.5} format={formatINR} />);
    await countUp();
    expect(screen.getByText('₹120.50')).toBeOnTheScreen();
  });
});

describe('Screen with motion on', () => {
  it('shows its content even if no focus event ever arrives', async () => {
    // A fresh element each time: React skips a rerender of the very same one.
    const page = () => (
      <Screen title="Home">
        <Text>body</Text>
      </Screen>
    );
    await render(page());
    await countUp();
    await screen.rerender(page());
    // toBeVisible fails for anything left at opacity 0.
    expect(screen.getByText('body')).toBeVisible();
  });
});
