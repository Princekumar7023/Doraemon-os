/**
 * Runs after install. NativeWind's `react-native-css-interop` reads React Native's deprecated
 * `ImageBackground` at start-up to add `className` to it, which prints a deprecation warning on
 * every launch. The app uses neither, so that one call is taken out. Does nothing when it is not
 * there, so a new version of the library cannot be broken by this.
 */
const fs = require('fs');
const path = require('path');

const CALL = /\(0, api_1\.remapProps\)\(react_native_1\.ImageBackground, \{[^}]*\}\);\r?\n?/;

function patch(source) {
  return source.replace(CALL, '');
}

if (require.main === module) {
  try {
    const file = path.join(
      path.dirname(require.resolve('react-native-css-interop/package.json')),
      'dist/runtime/components.js',
    );
    const source = fs.readFileSync(file, 'utf8');
    if (patch(source) !== source) fs.writeFileSync(file, patch(source));
  } catch (error) {
    // Never fails an install: the worst case is the warning.
    console.warn(`patch-css-interop: ${error.message}`);
  }
}

module.exports = { patch };
