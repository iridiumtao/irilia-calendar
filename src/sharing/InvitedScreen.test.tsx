import { fireEvent, render, screen } from '@testing-library/react-native';

import { InvitedScreen } from './InvitedScreen';
import { sampleInvite } from './testInvite';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

describe('InvitedScreen (placeholder)', () => {
  it('lists the invites and can start an own calendar instead', async () => {
    const startOwnCalendar = jest.fn();
    await render(
      <InvitedScreen
        invites={[sampleInvite(), sampleInvite({ id: 'cal2_me@x.co', invitedByEmail: 'other@x.co' })]}
        accept={jest.fn(() => Promise.resolve())}
        startOwnCalendar={startOwnCalendar}
        onSignOut={jest.fn()}
        signingOut={false}
      />,
    );
    expect(screen.getAllByRole('button', { name: '接受' })).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: '建立我自己的行事曆' }));
    expect(startOwnCalendar).toHaveBeenCalled();
  });
});
