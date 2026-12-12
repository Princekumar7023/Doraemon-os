// Reanimated's Jest mock only loads through its own resolver. React Native's preset already has
// one, so run Reanimated's first and let React Native's do the actual resolving.
const reanimated = require('react-native-reanimated/jest/resolver');
const reactNative = require('@react-native/jest-preset/jest/resolver');

module.exports = (request, options) =>
  reanimated(request, {
    ...options,
    defaultResolver: (path, next) =>
      reactNative(path, { ...next, defaultResolver: options.defaultResolver }),
  });
