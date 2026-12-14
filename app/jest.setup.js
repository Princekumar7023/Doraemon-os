// Gesture handler's own mocks of its native parts.
require('react-native-gesture-handler/jestSetup');

// AsyncStorage has no native module under Jest; this is its own in-memory mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The official mocks: every spring and timing lands on its final value at once.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
