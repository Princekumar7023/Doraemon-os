/**
 * Compiles the app's own code with the React Compiler, as Metro does on a phone (app.json
 * `experiments.reactCompiler`). Without this a test passes on code that crashes in Expo Go: the
 * compiler reads properties during render that the source only reads inside a callback.
 */
const path = require('path');

const { expo } = require('./app.json');
const [babelJestPath, options] = require('jest-expo/jest-preset').transform['\\.[jt]sx?$'];
const babelJest = require(babelJestPath);
const { createTransformer } = babelJest.default ?? babelJest;

const plain = createTransformer(options);
const compiled = expo.experiments?.reactCompiler
  ? createTransformer({ ...options, caller: { ...options.caller, supportsReactCompiler: true } })
  : plain;

// Metro never compiles node_modules, and the tests themselves are not app code.
const APP_CODE = ['app', 'src'].map((folder) => path.join(__dirname, folder) + path.sep);
const pick = (file) => (APP_CODE.some((folder) => file.startsWith(folder)) ? compiled : plain);

module.exports = {
  canInstrument: plain.canInstrument,
  getCacheKey: (source, file, config) => pick(file).getCacheKey(source, file, config),
  process: (source, file, config) => pick(file).process(source, file, config),
};
