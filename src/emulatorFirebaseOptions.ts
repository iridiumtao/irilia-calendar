// Firebase options for apps that only talk to the local emulators: emulator mode in
// src/firebase.ts and the Phase 0 test harness (e2e/phase0/native/harness/App.tsx).
// Every value is a placeholder. The emulators accept any apiKey, and a demo- project id can
// never reach a real Firebase project. The real app's config comes from the gitignored
// GoogleService files, never from here.
//
// The apiKey says it is fake but keeps the shape of a real key (39 characters, starting with
// "A") in case a native SDK checks the format. Do not start it with "AIza": secret scanners
// report that as a leaked Google API key. appId and messagingSenderId keep their real formats
// because the native SDKs check them; scanners do not treat them as secrets.
export const EMULATOR_API_KEY = 'A-FakeApiKey-for-the-Firebase-emulators';

export function emulatorFirebaseOptions(projectId: string) {
  if (!projectId.startsWith('demo-')) {
    throw new Error(`Emulator project id must start with "demo-": ${projectId}`);
  }
  return {
    apiKey: EMULATOR_API_KEY,
    appId: '1:123456789012:ios:abcdef0123456789',
    projectId,
    messagingSenderId: '123456789012',
    storageBucket: `${projectId}.appspot.com`,
    databaseURL: `https://${projectId}.firebaseio.com`,
  };
}
