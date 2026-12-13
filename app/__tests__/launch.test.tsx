import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import { StyleSheet, Text } from 'react-native';
import { withRepeat, withTiming } from 'react-native-reanimated';

import { LaunchGate } from '@/features/launch/LaunchGate';
import { holdSplash } from '@/features/launch/splash';
import { FontsProvider } from '@/theme/fonts';

/** The two things the app waits for, and whether the phone allows motion. */
let mockStatus = 'loading';
let mockFonts: [boolean, Error | null] = [false, null];
let mockMoving = false;

jest.mock('@/lib/auth', () => ({ useAuth: () => ({ status: mockStatus }) }));
jest.mock('@/theme/useMotion', () => ({ useMotion: () => mockMoving }));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => mockFonts }));
// As in a built app: Jest otherwise counts as Expo Go, which cannot change its splash.
let mockExpoGo = false;
jest.mock('expo', () => ({ ...jest.requireActual('expo'), isRunningInExpoGo: () => mockExpoGo }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  setOptions: jest.fn(),
  hide: jest.fn(),
}));
jest.mock('react-native-reanimated', () => {
  const mock = jest.requireActual('react-native-reanimated/mock');
  const { useState } = jest.requireActual('react');
  return {
    __esModule: true,
    ...mock,
    useSharedValue: (init: unknown) => useState(() => mock.useSharedValue(init))[0],
    withRepeat: jest.fn(mock.withRepeat),
    withTiming: jest.fn(mock.withTiming),
  };
});

const hide = SplashScreen.hide as jest.Mock;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockStatus = 'loading';
  mockFonts = [false, null];
  mockMoving = false;
  mockExpoGo = false;
});
afterEach(() => jest.useRealTimers());

// A fresh element each time: React skips a rerender of the very same one.
const app = () => (
  <FontsProvider>
    <LaunchGate>
      <Text>first screen</Text>
    </LaunchGate>
  </FontsProvider>
);
const start = () => render(app());
const update = () => screen.rerender(app());
const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
/**
 * The two frames the gate waits before lifting the splash. Separate from `pass`, because React
 * acts on a timer's state change only when its `act` ends.
 */
const frames = () => pass(50);
const robotLoads = () => fireEvent(screen.getByTestId('mascot-happy'), 'loadEnd');

const firstScreen = () => screen.queryByText('first screen');
const copy = () => screen.queryByTestId('launch-screen');
const appName = () => screen.queryByText('Doraemon');

const sessionReady = () => (mockStatus = 'signedIn');
const fontsReady = () => (mockFonts = [true, null]);

describe('while loading', () => {
  it('draws the copy exactly as app.json draws the native splash', async () => {
    const { expo } = require('../app.json');
    const [, native] = expo.plugins.find((plugin: unknown) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen');
    await start();

    expect(native.backgroundColor).toBe('#07080C');
    expect(StyleSheet.flatten(screen.getByTestId('launch-screen').props.style).backgroundColor).toBe(
      native.backgroundColor,
    );
    expect(StyleSheet.flatten(screen.getByTestId('mascot-happy').props.style)).toMatchObject({
      width: native.imageWidth,
      height: native.imageWidth,
    });
  });

  it('keeps the native splash and draws nothing but its copy', async () => {
    await start();
    await robotLoads();
    await pass(500);

    expect(hide).not.toHaveBeenCalled();
    expect(firstScreen()).toBeNull();
    expect(copy()).toBeOnTheScreen();
    expect(appName()).toBeNull();
  });

  it.each([
    ['the session', sessionReady],
    ['the fonts', fontsReady],
  ])('does not open with only %s ready', async (_name, ready) => {
    await start();
    ready();
    await update();
    await pass(500);

    expect(hide).not.toHaveBeenCalled();
    expect(firstScreen()).toBeNull();
  });
});

/** The native splash lifting, then the copy fading: everything after the app lets go. */
const finish = async () => {
  await frames();
  await pass(150);
  await pass(300);
};

describe('the native splash', () => {
  it('lifts off its copy, never off the app, which would flash', async () => {
    let underneath: unknown;
    hide.mockImplementationOnce(() => (underneath = copy()));
    await start();
    sessionReady();
    fontsReady();
    await update();
    await robotLoads();
    await frames();

    expect(underneath).not.toBeNull();
    // And the copy stays while Android takes the splash away, with the app ready behind it.
    expect(copy()).toBeOnTheScreen();
    expect(firstScreen()).toBeOnTheScreen();
  });

  it('does not lift before the copy has its robot', async () => {
    await start();
    sessionReady();
    fontsReady();
    await update();
    await frames();
    expect(hide).not.toHaveBeenCalled();
  });

  it('lifts anyway if the robot never reports in', async () => {
    await start();
    sessionReady();
    fontsReady();
    await update();
    await pass(600);
    await finish();

    expect(hide).toHaveBeenCalledTimes(1);
    expect(copy()).toBeNull();
    expect(firstScreen()).toBeVisible();
  });

  it('is told before the first render to go without a fade of its own', async () => {
    holdSplash();
    expect(SplashScreen.setOptions).toHaveBeenCalledWith({ duration: 0, fade: false });
  });

  it('is left alone in Expo Go, where it cannot be changed', async () => {
    mockExpoGo = true;
    holdSplash();
    expect(SplashScreen.setOptions).not.toHaveBeenCalled();
  });
});

describe('a quick start', () => {
  it.each(['signedIn', 'signedOut'])('goes from the splash into the app, with no name (%s)', async (status) => {
    await start();
    await robotLoads();
    mockStatus = status;
    fontsReady();
    await update();
    expect(appName()).toBeNull();
    await finish();

    expect(firstScreen()).toBeVisible();
    expect(copy()).toBeNull();
    expect(hide).toHaveBeenCalledTimes(1);

    // Nothing left over fires later.
    await pass(10_000);
    expect(hide).toHaveBeenCalledTimes(1);
    expect(copy()).toBeNull();
  });

  it('opens without waiting when a font fails to load', async () => {
    await start();
    await robotLoads();
    sessionReady();
    mockFonts = [false, new Error('bad font file')];
    await update();
    await finish();

    expect(firstScreen()).toBeVisible();
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('fades the copy away over the first screen', async () => {
    mockMoving = true;
    await start();
    await robotLoads();
    sessionReady();
    fontsReady();
    await update();
    await frames();
    expect(withTiming).not.toHaveBeenCalled();

    await pass(150);
    expect(withTiming).toHaveBeenCalledWith(0, { duration: 250 });
    expect(copy()).toBeOnTheScreen();

    await pass(300);
    expect(copy()).toBeNull();
    expect(firstScreen()).toBeVisible();
  });
});

describe('a slow start', () => {
  it('hands over to the copy after 600 ms, once its robot is drawn', async () => {
    await start();
    fontsReady();
    await update();

    await pass(599);
    await robotLoads();
    expect(hide).not.toHaveBeenCalled();
    expect(appName()).toBeNull();

    await pass(1);
    await frames();
    expect(hide).toHaveBeenCalledTimes(1);
    expect(copy()).toBeOnTheScreen();
    expect(appName()).toBeOnTheScreen();
    expect(firstScreen()).toBeNull();
  });

  it('keeps the native splash while the copy has no robot yet', async () => {
    await start();
    await pass(2000);
    expect(hide).not.toHaveBeenCalled();

    await robotLoads();
    await frames();
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('adds the name only once it can be drawn in its own face', async () => {
    await start();
    await pass(700);
    expect(appName()).toBeNull();

    fontsReady();
    await update();
    expect(appName()).toHaveStyle({ fontFamily: 'RozhaOne_400Regular' });
  });

  it('floats the robot while it waits, then fades into the app', async () => {
    mockMoving = true;
    await start();
    fontsReady();
    await update();
    await pass(600);
    await robotLoads();
    await frames();
    await pass(150);
    expect(withRepeat).toHaveBeenCalled();
    expect(copy()).toBeOnTheScreen();

    sessionReady();
    await update();
    expect(firstScreen()).toBeOnTheScreen();
    expect(copy()).toBeOnTheScreen();

    await pass(300);
    expect(copy()).toBeNull();
    expect(firstScreen()).toBeVisible();
    expect(hide).toHaveBeenCalledTimes(1);
  });
});

describe('giving up after 4 seconds', () => {
  it('opens the app although neither the fonts nor the session arrived', async () => {
    await start();
    await pass(3999);
    expect(firstScreen()).toBeNull();
    expect(hide).not.toHaveBeenCalled();

    await pass(1);
    await finish();
    expect(firstScreen()).toBeVisible();
    expect(copy()).toBeNull();
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('stays open when they arrive late', async () => {
    await start();
    await pass(4000);
    await finish();

    sessionReady();
    fontsReady();
    await update();
    expect(firstScreen()).toBeVisible();
    expect(copy()).toBeNull();
    expect(hide).toHaveBeenCalledTimes(1);
  });
});

describe('with reduce motion on', () => {
  it('shows each step at once, with no animation', async () => {
    await start();
    fontsReady();
    await update();
    await pass(600);
    await robotLoads();
    await frames();
    await pass(150);
    expect(appName()).toBeOnTheScreen();

    sessionReady();
    await update();

    // Gone in the same step, not faded.
    expect(copy()).toBeNull();
    expect(firstScreen()).toBeVisible();
    expect(withRepeat).not.toHaveBeenCalled();
    expect(withTiming).not.toHaveBeenCalled();
  });
});

describe('a splash module that fails', () => {
  it('is never fatal', async () => {
    (SplashScreen.preventAutoHideAsync as jest.Mock).mockRejectedValueOnce(new Error('no splash'));
    (SplashScreen.setOptions as jest.Mock).mockImplementationOnce(() => {
      throw new Error('no options');
    });
    hide.mockImplementationOnce(() => {
      throw new Error('no splash');
    });

    expect(() => holdSplash()).not.toThrow();
    await start();
    await robotLoads();
    sessionReady();
    fontsReady();
    await update();
    await finish();

    expect(firstScreen()).toBeVisible();
    expect(copy()).toBeNull();
  });
});
