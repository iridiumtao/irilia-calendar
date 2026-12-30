import { EMULATOR_API_KEY, emulatorFirebaseOptions } from './emulatorFirebaseOptions';

describe('emulatorFirebaseOptions', () => {
  it('uses a placeholder apiKey that secret scanners do not read as a Google API key', () => {
    expect(EMULATOR_API_KEY).not.toMatch(/AIza[0-9A-Za-z_-]{35}/);
    // Same shape as a real key, in case a native SDK checks the format.
    expect(EMULATOR_API_KEY).toMatch(/^A[\w-]{38}$/);
  });

  it('builds options for a demo project', () => {
    const options = emulatorFirebaseOptions('demo-irilia-dev');
    expect(options.projectId).toBe('demo-irilia-dev');
    expect(options.apiKey).toBe(EMULATOR_API_KEY);
  });

  it('refuses a project id that could reach a real Firebase project', () => {
    expect(() => emulatorFirebaseOptions('irilia-calendar')).toThrow('demo-');
  });
});
