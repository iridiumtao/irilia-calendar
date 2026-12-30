import { render, screen } from '@testing-library/react-native';

import { NewInviteNotice } from './NewInviteNotice';
import { sampleInvite } from './testInvite';

describe('NewInviteNotice (placeholder)', () => {
  it('shows nothing without invites', async () => {
    await render(<NewInviteNotice invites={[]} accept={jest.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows an accept button per invite', async () => {
    await render(<NewInviteNotice invites={[sampleInvite()]} accept={jest.fn(() => Promise.resolve())} />);
    expect(screen.getByRole('button', { name: '接受' })).toBeTruthy();
  });
});
