import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ActionSheet } from '@/components/ui/ActionSheet';
import { BigNumber } from '@/components/ui/BigNumber';
import { SavedMark } from '@/features/assistant/ActionPreview';
import { Orb } from '@/features/assistant/Orb';
import { Celebration } from '@/features/habits/Celebration';
import { LaunchingContext } from '@/components/ui/launching';
import { Screen } from '@/components/ui/Screen';
import { Ring, SpendBars } from '@/features/home/charts';
import { Donut } from '@/features/money/Donut';
import { TileEnter } from '@/features/home/TileEnter';
import { Shimmer } from '@/features/daily/parts';
import { formatINR } from '@/lib/dates';
import { motion } from '@/theme/theme';

// The other tests run with motion off. These run it on, the way a phone does.
jest.mock('@/theme/useMotion', () => ({ useMotion: () => true }));

// A first screen as the phone delivers it: not yet reported as focused, and no focus event.
let mockFocused = false;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused, useFocusEffect: () => {} }));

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

beforeEach(() => {
  jest.useFakeTimers();
  mockFocused = false;
});
afterEach(() => jest.useRealTimers());

const countUp = () => act(() => jest.advanceTimersByTime(2000));

describe('BigNumber with motion on', () => {
  it('reaches a figure that arrives after loading', async () => {
    await render(<BigNumber value={undefined} format={formatINR} />);
    expect(screen.getByText('₹—')).toBeOnTheScreen();

    await screen.rerender(<BigNumber value={2570} format={formatINR} />);
    await countUp();
    expect(screen.getByText('₹2,570')).toBeOnTheScreen();
  });

  it('never shows paise on the way to a whole figure', async () => {
    await render(<BigNumber value={2570} format={formatINR} />);
    for (let step = 0; step < 8; step += 1) {
      await act(() => jest.advanceTimersByTime(80));
      expect(screen.getByText(/₹/).props.children).not.toContain('.');
    }
    expect(screen.getByText('₹2,570')).toBeOnTheScreen();
  });

  it('follows every later change, including through another load', async () => {
    await render(<BigNumber value={2570} format={formatINR} />);
    await countUp();
    expect(screen.getByText('₹2,570')).toBeOnTheScreen();

    await screen.rerender(<BigNumber value={undefined} format={formatINR} />);
    await screen.rerender(<BigNumber value={120.5} format={formatINR} />);
    await countUp();
    expect(screen.getByText('₹120.50')).toBeOnTheScreen();
  });
});

describe('a number that counts up once', () => {
  it('counts to its first figure, then shows later ones as they are', async () => {
    await render(<BigNumber once value={2570} format={formatINR} />);
    expect(screen.queryByText('₹2,570')).toBeNull();
    await countUp();
    expect(screen.getByText('₹2,570')).toBeOnTheScreen();

    await screen.rerender(<BigNumber once value={3000} format={formatINR} />);
    expect(screen.getByText('₹3,000')).toBeOnTheScreen();
  });
});

describe('Home with motion on', () => {
  const tile = (launching: boolean) => (
    <LaunchingContext value={launching}>
      <TileEnter index={3}>
        <Text>card</Text>
      </TileEnter>
    </LaunchingContext>
  );

  it('never fades a tile out under the splash, during the launch or after it', async () => {
    await render(tile(true));
    expect(screen.getByText('card')).toBeVisible();
    await screen.rerender(tile(false));
    await countUp();
    await screen.rerender(tile(false));
    expect(screen.getByText('card')).toBeVisible();
  });

  it('brings a tile in at any other time', async () => {
    await render(tile(false));
    await countUp();
    // The stock mock reads the style only as it renders.
    await screen.rerender(tile(false));
    await screen.rerender(tile(false));
    expect(screen.getByText('card')).toBeVisible();
  });

  it('draws a filling ring and filling bars', async () => {
    await render(
      <>
        <Ring testID="ring" share={0.5} tone="green" diameter={100} thickness={10} label="Paani">
          <Text>figure</Text>
        </Ring>
        <SpendBars days={['2026-12-12', '2026-12-13']} amounts={[10, 20]} today="2026-12-13" />
      </>,
    );
    await countUp();
    expect(screen.getByTestId('ring-arc', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('spend-fill-2026-12-13', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText('Aaj, 13 Dec: ₹20')).toBeOnTheScreen();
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

describe('the first Screen after launch', () => {
  const page = (launching: boolean) => (
    <LaunchingContext value={launching}>
      <Screen title="Home">
        <Text>body</Text>
      </Screen>
    </LaunchingContext>
  );

  it('is in place from its very first frame, as the splash lifts over it', async () => {
    await render(page(true));
    expect(screen.getByText('body')).toBeVisible();
  });

  it('does not blink when focus is reported late, or when the launch is over', async () => {
    await render(page(true));
    mockFocused = true;
    await screen.rerender(page(false));
    await screen.rerender(page(false));
    expect(screen.getByText('body')).toBeVisible();
  });

  it('arrives like any other page after it has been left', async () => {
    mockFocused = true;
    await render(page(true));
    mockFocused = false;
    await screen.rerender(page(false));

    // Coming back starts the entrance: the page is at opacity 0 for this one frame.
    mockFocused = true;
    await screen.rerender(page(false));
    await screen.rerender(page(false));
    await countUp();
    await screen.rerender(page(false));
    expect(screen.getByText('body')).toBeVisible();
  });
});

describe('the Assistant orb with motion on', () => {
  it.each(['idle', 'thinking', 'dim'] as const)('draws %s, in front and behind other screens', async (state) => {
    mockFocused = true;
    await render(<Orb state={state} size={160} pulseKey={1} />);
    expect(screen.getByTestId(`orb-${state}`)).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTime(10_000));

    // Another tab in front: everything stops, and the orb is still drawn.
    mockFocused = false;
    await screen.rerender(<Orb state={state} size={160} pulseKey={2} />);
    expect(screen.getByTestId(`orb-${state}`)).toBeOnTheScreen();
    await screen.unmount();
  });

  it('a saved proposal shows the gold check, then folds into its line', async () => {
    await render(<SavedMark text="Saved: 500 ml paani" moving />);
    expect(screen.getByTestId('proposal-saved')).toBeOnTheScreen();
    expect(screen.queryByText('Saved: 500 ml paani')).toBeNull();
    await act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByText('Saved: 500 ml paani')).toBeVisible();
  });
});

describe('Money charts with motion on', () => {
  it('uncovers the donut once over its slices', async () => {
    await render(
      <Donut
        slices={[
          { key: 'Food', value: 1, colour: 'a' },
          { key: 'Rent', value: 3, colour: 'b' },
        ]}
        diameter={200}
        thickness={28}
        label="donut">
        <Text>total</Text>
      </Donut>,
    );
    await countUp();
    expect(screen.getByTestId('donut-cover', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('slice-Food', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('slice-Rent', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('the briefing and learning cards with motion on', () => {
  it('shows a shimmer that is not a spinner, and lines that end up in place', async () => {
    const card = () => (
      <>
        <Shimmer testID="x-loading" />
        <TileEnter index={2} step={motion.daily.lineStepMs} style={{ flexGrow: 1 }}>
          <Text>ek line</Text>
        </TileEnter>
      </>
    );
    await render(card());
    await countUp();
    // The stock mock reads the style only as it renders.
    await screen.rerender(card());
    await screen.rerender(card());
    expect(screen.getByTestId('x-loading')).toBeOnTheScreen();
    expect(screen.getByText('ek line')).toBeVisible();
  });

  it('has Home’s seven tiles all in within 300 ms', () => {
    expect(6 * motion.home.stepMs + motion.home.enterMs).toBeLessThanOrEqual(300);
  });
});

describe('the habit celebration with motion on', () => {
  const shown = () => screen.queryByTestId('celebration', { includeHiddenElements: true });

  it('bursts once for a new run, for one second', async () => {
    await render(<Celebration run={0} />);
    expect(shown()).toBeNull();

    await screen.rerender(<Celebration run={1} />);
    expect(shown()).toBeTruthy();
    await act(() => jest.advanceTimersByTime(motion.celebrateMs));
    expect(shown()).toBeNull();
    await screen.rerender(<Celebration run={1} />);
    expect(shown()).toBeNull();
  });
});

describe('the bottom sheet with motion on', () => {
  it('fades in', async () => {
    await render(<ActionSheet testID="sheet" sections={[]} onClose={() => {}} />);
    expect(screen.getByTestId('sheet').props.animationType).toBe('fade');
  });
});
