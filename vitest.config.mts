import { defineConfig } from 'vitest/config';

// Tests run in Node against the Firestore emulator. The app's RNFirebase modular API mirrors the
// Firebase JS SDK, so the data layer is tested by resolving RNFirebase to the JS SDK.
export default defineConfig({
  resolve: {
    alias: { '@react-native-firebase/firestore': 'firebase/firestore' },
  },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 20000,
  },
});
