import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { DEFAULT_LOOK } from '../../model/appearanceDefaults';
import { MealColor, MealIcon, MealType, Role, MemberPicture } from '../../model/mealPlan';
import { setLanguageForTests } from '../i18n';
import type { People, Person } from '../people';
import { SettingsScreen } from './SettingsScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const mia: Person = { uid: 'mia', name: 'Mia', initial: 'M', dot: '#4B635F', dotInk: '#fff', picture: MemberPicture.Letter, faceBg: '#4B635F', listColors: DEFAULT_LOOK.listColors };
const leo: Person = { uid: 'leo', name: 'Leo', initial: 'L', dot: '#EACAEE', dotInk: '#000', picture: MemberPicture.Letter, faceBg: '#EACAEE', listColors: DEFAULT_LOOK.listColors };

const setup = async (people: Partial<People> = {}, onCreateAccount?: () => void) => {
  const props = {
    people: { me: mia, partner: leo, myRole: Role.Owner, partnerRole: Role.Editor, canEdit: true, ...people },
    look: DEFAULT_LOOK,
    background: '#E8F3F1',
    onBackground: jest.fn(),
    onMemberColor: jest.fn(),
    onTypeColor: jest.fn(),
    onTypeIcon: jest.fn(),
    onTypeName: jest.fn(),
    onListColor: jest.fn(),
    showTypeNames: false,
    onShowTypeNames: jest.fn(),
    onReset: jest.fn(),
    onUndoReset: jest.fn(),
    onOpenLicenses: jest.fn(),
    onOpenSupport: jest.fn(),
    onPicture: jest.fn(),
    onSignOut: jest.fn(),
    onBack: jest.fn(),
    onCreateAccount,
  };
  await render(<SettingsScreen {...props} />);
  return props;
};

describe('SettingsScreen', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('turns on type names for plans with no name', async () => {
    const { onShowTypeNames } = await setup();
    await fireEvent(screen.getByRole('switch', { name: 'Show the type for plans with no name' }), 'valueChange', true);
    expect(onShowTypeNames).toHaveBeenCalledWith(true);
  });

  it('offers an account to a guest only', async () => {
    const onCreateAccount = jest.fn();
    await setup({}, onCreateAccount);
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(onCreateAccount).toHaveBeenCalled();
    await screen.unmount();
    await setup();
    expect(screen.queryByRole('button', { name: 'Create account' })).toBeNull();
  });

  it('changes your colour from a suggested one', async () => {
    const { onMemberColor } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Change picture and color: You' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Color' }));
    await fireEvent.press(screen.getByRole('radio', { name: '#F2C230' }));
    expect(onMemberColor).toHaveBeenCalledWith('mia', '#F2C230');
  });

  it('saves the original color again when it is reselected in the same sheet', async () => {
    const { onMemberColor } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Change picture and color: You' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Color' }));
    await fireEvent.press(screen.getByRole('radio', { name: '#F2C230' }));
    await fireEvent.press(screen.getByRole('radio', { name: '#4B635F' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));

    expect(onMemberColor.mock.calls).toEqual([
      ['mia', '#F2C230'],
      ['mia', '#4B635F'],
    ]);
  });

  it('keeps drags on the color sheet away from the page’s swipe back', async () => {
    await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Change picture and color: You' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Color' }));
    // Touches in a Modal still bubble to its React parents, so the page must not be one of them.
    const swipeable = [];
    for (let el = screen.getByLabelText('Dark to light').parent; el; el = el.parent) {
      if (el.props.onMoveShouldSetResponderCapture) swipeable.push(el);
    }
    expect(swipeable).toHaveLength(0);
  });

  it('closes the color sheet once it has slid away', async () => {
    await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Change picture and color: You' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Done' })).toBeNull());
  });

  it('picks your picture, which opens first', async () => {
    const { onPicture } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Change picture and color: You' }));
    expect(screen.getByRole('radio', { name: 'Letter M' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByText('It shows next to your plans, for you and Leo.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Komodo dragon' }));
    expect(onPicture).toHaveBeenCalledWith('komodo');
    await fireEvent.press(screen.getByRole('radio', { name: 'Iri' }));
    expect(onPicture).toHaveBeenLastCalledWith('iri');
  });

  it('picks a meal type’s icon, showing which type has each icon now', async () => {
    const { onTypeIcon } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Change color: Eat out' }));
    expect(screen.getByRole('radio', { name: 'Chef hat, Self cook' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Pizza' }));
    expect(onTypeIcon).toHaveBeenCalledWith(MealType.EatOut, MealIcon.Pizza);
  });

  it('takes a typed colour code for a meal type', async () => {
    const { onTypeColor } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Change color: Eat out' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Color' }));
    await fireEvent.changeText(screen.getByLabelText('Color code'), '123abc');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(onTypeColor).toHaveBeenCalledWith(MealType.EatOut, '#123ABC');
  });

  it('renames a meal type from the sheet title', async () => {
    const { onTypeName } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Change color: Eat out' }));
    await fireEvent.changeText(screen.getByLabelText('Name for Eat out'), 'Takeout');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(onTypeName).toHaveBeenCalledWith(MealType.EatOut, 'Takeout');
  });

  it('changes a list background', async () => {
    const { onListColor } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Change color: Mint' }));
    await fireEvent.press(screen.getByRole('radio', { name: '#FFD6BC' }));
    expect(onListColor).toHaveBeenCalledWith(MealColor.Color3, '#FFD6BC');
  });

  it('goes back to the original look, with Undo', async () => {
    const { onReset, onUndoReset } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the original look' }));
    expect(onReset).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndoReset).toHaveBeenCalled();
  });

  it('lets a viewer change only their own phone’s colours', async () => {
    await setup({ myRole: Role.Viewer, canEdit: false });
    expect(screen.getByRole('button', { name: 'Change picture and color: You' }).props.accessibilityState).toMatchObject({
      disabled: false,
    });
    expect(screen.getByRole('button', { name: 'Change color: Eat out' }).props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });
});
