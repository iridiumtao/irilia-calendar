import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { SUPPORT_URL } from '../appLinks';
import { setLanguageForTests } from '../i18n';
import { SupportScreen } from './SupportScreen';


jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
describe('SupportScreen', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('opens the support page in the browser', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<SupportScreen background="#E8F3F1" onBack={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Open the support page' }));
    expect(openURL).toHaveBeenCalledWith(SUPPORT_URL);
  });

  it('goes back to Settings', async () => {
    const onBack = jest.fn();
    await render(<SupportScreen background="#E8F3F1" onBack={onBack} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
    expect(onBack).toHaveBeenCalled();
  });
});
