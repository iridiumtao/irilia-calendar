import { DEFAULT_PERSONAL_SETTINGS, readPersonalSettings } from './personalSettings';

jest.mock('@react-native-firebase/firestore', () => ({}));

describe('readPersonalSettings', () => {
  it('uses the defaults for a missing document', () => {
    expect(readPersonalSettings(undefined)).toEqual(DEFAULT_PERSONAL_SETTINGS);
  });

  it('reads what was chosen', () => {
    expect(readPersonalSettings({ background: '#fff7ec', members: { leo: '#F2C230' }, showTypeNames: true })).toEqual({
      theme: { background: '#FFF7EC', members: { leo: '#F2C230' } },
      showTypeNames: true,
    });
  });

  it('ignores values it cannot use', () => {
    expect(readPersonalSettings({ background: 7, members: { leo: 'green', mia: '#123ABC' }, showTypeNames: 'yes' })).toEqual({
      theme: { background: null, members: { mia: '#123ABC' } },
      showTypeNames: false,
    });
    expect(readPersonalSettings({ members: ['#123ABC'] })).toEqual(DEFAULT_PERSONAL_SETTINGS);
  });
});
