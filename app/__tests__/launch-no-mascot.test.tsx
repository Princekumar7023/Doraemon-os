import { act, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import { Text } from 'react-native';

import { LaunchGate } from '@/features/launch/LaunchGate';

let mockStatus = 'loading';

jest.mock('@/lib/auth', () => ({ useAuth: () => ({ status: mockStatus }) }));
jest.mock('@/theme/fonts', () => ({
  ...jest.requireActual('@/theme/fonts'),
  useFontsStatus: () => ({ loaded: true, settled: true }),
}));
jest.mock('expo-splash-screen', () => ({ setOptions: jest.fn(), hide: jest.fn() }));
// As if the robot's picture had never been added to the project.
jest.mock('../assets/mascot/happy.png', () => {
  throw new Error('Cannot find module');
});

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const app = () => (
  <LaunchGate>
    <Text>first screen</Text>
  </LaunchGate>
);
const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

it('starts without the robot: nothing crashes and nothing waits for it', async () => {
  await render(app());
  expect(screen.queryByTestId('mascot-happy')).toBeNull();

  await pass(600);
  await pass(50);
  expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('launch-screen')).toBeOnTheScreen();

  mockStatus = 'signedOut';
  await screen.rerender(app());
  await pass(150);
  expect(screen.getByText('first screen')).toBeVisible();
  expect(screen.queryByTestId('launch-screen')).toBeNull();
});
