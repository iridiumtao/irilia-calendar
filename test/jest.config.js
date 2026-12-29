// Security Rules and data-layer tests, run by `npm run test:rules` inside the Firestore emulator.
// The app's RNFirebase modular API mirrors the Firebase JS SDK, so src/data is tested in Node by
// resolving RNFirebase Firestore to the JS SDK. Plain Node rather than the jest-expo preset: that
// preset resolves packages to their React Native builds, which cannot reach the emulator.
const babelPresetExpo = require.resolve('babel-preset-expo', {
  paths: [require.resolve('expo/package.json')],
});

module.exports = {
  rootDir: '..',
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  transform: { '\\.ts$': ['babel-jest', { presets: [babelPresetExpo] }] },
  moduleNameMapper: {
    '^@react-native-firebase/firestore$': 'firebase/firestore',
    '^expo-file-system$': '<rootDir>/test/fakeFileSystem.ts',
  },
  testTimeout: 20000,
  // The test files share one emulator project and clear it before each test, so they run one at a time.
  maxWorkers: 1,
};
