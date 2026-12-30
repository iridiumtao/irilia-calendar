import { fireEvent, render, screen } from '@testing-library/react-native';

import { EmailNotVerifiedError } from '../calendar/myCalendar';
import { InviteCard } from './InviteCard';
import { sampleInvite } from './testInvite';

describe('InviteCard (placeholder)', () => {
  it('shows who the invite is from and accepts it', async () => {
    const accept = jest.fn(() => Promise.resolve());
    const invite = sampleInvite();
    await render(<InviteCard invite={invite} accept={accept} />);
    expect(screen.getByText(/owner@x.co/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: '接受' }));
    expect(accept).toHaveBeenCalledWith(invite);
  });

  it('asks to verify the email when accepting needs it', async () => {
    const accept = jest.fn(() => Promise.reject(new EmailNotVerifiedError()));
    await render(<InviteCard invite={sampleInvite()} accept={accept} />);
    await fireEvent.press(screen.getByRole('button', { name: '接受' }));
    expect(await screen.findByText(/先到信箱/)).toBeTruthy();
  });

  it('says the invite may be gone on any other failure', async () => {
    const accept = jest.fn(() => Promise.reject(new Error('permission-denied')));
    await render(<InviteCard invite={sampleInvite()} accept={accept} />);
    await fireEvent.press(screen.getByRole('button', { name: '接受' }));
    expect(await screen.findByText(/可能已經被取消/)).toBeTruthy();
  });
});
