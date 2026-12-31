import { DEFAULT_LOOK } from '../../model/appearanceDefaults';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { MemberPicture, Role, type InviteEntry } from '../../model/mealPlan';
import { setLanguageForTests } from '../i18n';
import type { People, Person } from '../people';
import { MembersScreen } from './MembersScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const mia: Person = { uid: 'mia', name: 'Mia', initial: 'M', dot: '#000', dotInk: '#fff', picture: MemberPicture.Letter, faceBg: '#000', listColors: DEFAULT_LOOK.listColors };
const leo: Person = { uid: 'leo', name: 'Leo', initial: 'L', dot: '#000', dotInk: '#000', picture: MemberPicture.Letter, faceBg: '#000', listColors: DEFAULT_LOOK.listColors };

const sent = { email: 'leo@example.test', code: 'K7mQ29xRTb' };

const setup = async (people: Partial<People>, overrides: Partial<React.ComponentProps<typeof MembersScreen>> = {}) => {
  const props = {
    people: { me: mia, partner: leo, myRole: Role.Owner, partnerRole: Role.Editor, canEdit: true, ...people },
    myEmail: 'mia@example.test',
    emailVerified: true,
    verifyLink: { resend: jest.fn(), retryAfterMs: () => 0 },
    pendingInvite: null,
    syncLine: '已同步',
    onBack: jest.fn(),
    onInvite: jest.fn(),
    onCancelInvite: jest.fn(),
    onShareInvite: jest.fn(),
    findInviteByCode: jest.fn(async () => null),
    onJoin: jest.fn(),
    onRole: jest.fn(),
    onStopSharing: jest.fn(),
    onLeave: jest.fn(),
    onOpenSettings: jest.fn(),
    ...overrides,
  };
  await render(<MembersScreen {...props} />);
  return props;
};

describe('MembersScreen', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('lets the owner choose what the other person can do', async () => {
    const { onRole } = await setup({});
    expect(screen.getByLabelText('Leo, Can edit')).toBeTruthy();
    const [edit, look] = screen.getAllByRole('radio');
    expect(edit.props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(edit);
    expect(onRole).not.toHaveBeenCalled();
    await fireEvent.press(look);
    expect(onRole).toHaveBeenCalledWith(Role.Viewer);
  });

  it('asks before the owner stops sharing', async () => {
    const { onStopSharing } = await setup({});
    await fireEvent.press(screen.getByText('Stop sharing'));
    expect(screen.getByText('Stop sharing with Leo?')).toBeTruthy();
    await fireEvent.press(screen.getAllByText('Keep sharing')[0]);
    expect(screen.queryByText('Stop sharing with Leo?')).toBeNull();
    expect(onStopSharing).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Stop sharing'));
    await fireEvent.press(screen.getAllByText('Stop sharing')[1]);
    expect(onStopSharing).toHaveBeenCalled();
  });

  it('invites by email when the seat is empty, and checks the address first', async () => {
    const { onInvite } = await setup({ partner: null, partnerRole: null });
    expect(screen.getByText('Empty seat')).toBeTruthy();
    const input = screen.getByLabelText('Email');

    await fireEvent.changeText(input, 'leo');
    await fireEvent.press(screen.getByText('Invite'));
    expect(screen.getByText('Enter a full email address, like name@example.com.')).toBeTruthy();

    await fireEvent.changeText(input, 'MIA@example.test');
    await fireEvent.press(screen.getByText('Invite'));
    expect(screen.getByText('That’s your own email. Enter the other person’s email.')).toBeTruthy();
    expect(onInvite).not.toHaveBeenCalled();

    await fireEvent.changeText(input, ' leo@example.test ');
    await fireEvent.press(screen.getByText('Invite'));
    expect(onInvite).toHaveBeenCalledWith('leo@example.test');
  });

  it('offers a guest an account instead of the invite form, which needs an email', async () => {
    const onCreateAccount = jest.fn();
    await setup({ partner: null, partnerRole: null }, { myEmail: null, emailVerified: false, onCreateAccount });
    expect(screen.queryByLabelText('Email')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(onCreateAccount).toHaveBeenCalled();
  });

  it('lets a guest join with a code, though they cannot invite', async () => {
    const found = { id: 'leo_x', code: 'K7mQ29xRTb' } as InviteEntry;
    const { onJoin } = await setup(
      { partner: null, partnerRole: null },
      { myEmail: null, emailVerified: false, onCreateAccount: jest.fn(), findInviteByCode: jest.fn(async () => found) },
    );
    expect(screen.queryByRole('button', { name: 'Invite' })).toBeNull();
    expect(screen.getByText('Enter the code they sent you.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Invite code'), 'K7mQ2-9xRTb');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(onJoin).toHaveBeenCalledWith(found);
  });

  it('asks an owner with an unverified email to verify before inviting', async () => {
    await setup({ partner: null, partnerRole: null }, { emailVerified: false });
    expect(screen.getByText('Open the link we sent to mia@example.test. Then you can invite someone.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send the link again' })).toBeTruthy();
  });

  it('tells someone alone which email to be invited at', async () => {
    await setup({ partner: null, partnerRole: null });
    expect(
      screen.getByText('Enter the code they sent you, or ask them to invite mia@example.test.'),
    ).toBeTruthy();
  });

  it('shows a sent invite on the seat and can cancel it', async () => {
    const { onCancelInvite } = await setup({ partner: null, partnerRole: null }, { pendingInvite: sent });
    expect(screen.getAllByText('Invited')).toHaveLength(2);
    // The app sends no email, so the owner is told to pass the address on.
    expect(screen.getByText(/Waiting for leo@example.test to join. Irilia doesn’t send them an email/)).toBeTruthy();
    expect(screen.queryByLabelText('Email')).toBeNull();
    await fireEvent.press(screen.getByText('Cancel invite'));
    expect(onCancelInvite).toHaveBeenCalledWith('leo@example.test');
  });

  it('shows the code of a sent invite, and none for an invite made before codes', async () => {
    const props = await setup({ partner: null, partnerRole: null }, { pendingInvite: sent });
    expect(screen.getByText('K7mQ2-9xRTb')).toBeTruthy();
    expect(screen.getByText(/It works once, for whoever uses it first/)).toBeTruthy();
    await screen.rerender(<MembersScreen {...props} pendingInvite={{ ...sent, code: null }} />);
    expect(screen.queryByText('Invite code')).toBeNull();
    expect(screen.getByText(/tell them to sign up with this address/)).toBeTruthy();
  });

  it('joins someone else’s calendar with their code', async () => {
    const found = { id: 'leo_x', code: 'K7mQ29xRTb' } as InviteEntry;
    const { onJoin } = await setup(
      { partner: null, partnerRole: null },
      { findInviteByCode: jest.fn(async () => found) },
    );
    await fireEvent.changeText(screen.getByLabelText('Invite code'), 'K7mQ2-9xRTb');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(onJoin).toHaveBeenCalledWith(found);
  });

  it('can share a sent invite again', async () => {
    const { onShareInvite } = await setup({ partner: null, partnerRole: null }, { pendingInvite: sent });
    await fireEvent.press(screen.getByRole('button', { name: 'Share invite' }));
    expect(onShareInvite).toHaveBeenCalledWith(sent);
  });

  it('starts a clean form once the invite is cancelled', async () => {
    const props = await setup({ partner: null, partnerRole: null });
    await fireEvent.changeText(screen.getByLabelText('Email'), 'leo@example.test');
    await fireEvent.press(screen.getByText('Invite'));
    await screen.rerender(<MembersScreen {...props} pendingInvite={sent} />);
    await screen.rerender(<MembersScreen {...props} pendingInvite={null} />);
    expect(screen.queryByText('You invited leo@example.test.')).toBeNull();
  });

  it('lets an editor see their role and leave, but not manage sharing', async () => {
    const { onLeave } = await setup({ myRole: Role.Editor, partnerRole: Role.Owner });
    expect(screen.getByLabelText('Mia, You · Can edit')).toBeTruthy();
    expect(screen.getByLabelText('Leo, Started this calendar')).toBeTruthy();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryByText('Stop sharing')).toBeNull();
    await fireEvent.press(screen.getByText('Leave this calendar'));
    await fireEvent.press(screen.getByText('Leave'));
    expect(onLeave).toHaveBeenCalled();
  });

  it('offers no changes before the role is known', async () => {
    await setup({ myRole: null, partnerRole: null, canEdit: false });
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryByText('Leave this calendar')).toBeNull();
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
  });

  it('asks for a code, not an invite to an address Apple made up', async () => {
    await setup({ partner: null, partnerRole: null }, { myEmail: 'x7k2@privaterelay.appleid.com' });
    expect(screen.getByText('Enter the code they sent you.')).toBeTruthy();
    expect(screen.queryByText(/privaterelay/)).toBeNull();
  });
});
