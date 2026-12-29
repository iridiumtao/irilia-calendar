// Ports and identifiers shared by the runner, the Node tests and the native scenarios.
// The app on a device reaches every port at 127.0.0.1 (iOS Simulator shares the host
// loopback; Android uses `adb reverse`).
export const PROJECT = 'demo-irilia'; // demo- projects can never reach the real Firebase project
export const PORTS = {
  firestore: 8280,
  firestoreWs: 9280,
  auth: 9299,
  hub: 4481,
  logging: 4581,
  commands: 8290, // command server the harness app polls
  deviceFirestore: 8291, // cuttable proxy in front of the Firestore emulator
  metro: 8090,
};
export const APP_ID = 'com.irilia.calendar';
export const HOST = '127.0.0.1';
export const FIRESTORE_REST = `http://${HOST}:${PORTS.firestore}/v1/projects/${PROJECT}/databases/(default)/documents`;
