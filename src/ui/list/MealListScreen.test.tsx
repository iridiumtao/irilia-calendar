import { DEFAULT_LOOK } from '../../model/appearanceDefaults';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { MealColor, MealType, type Meal, MemberPicture } from '../../model/mealPlan';
import { setLanguageForTests } from '../i18n';
import { ShowTypeNames, type Person } from '../people';
import { MealListScreen } from './MealListScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const at = (ms: number) => ({ toMillis: () => ms }) as never;
const meal: Meal = {
  date: '2027-01-12',
  ownerUid: 'mia',
  type: MealType.Cook,
  name: 'Mapo tofu',
  backgroundColor: MealColor.Color1,
  items: {
    b: { text: 'Fry the pork', done: false, addedAt: at(2) },
    a: { text: 'Cut the tofu', done: true, addedAt: at(1) },
  },
  deletedAt: null,
  deletedBy: null,
  updatedBy: 'mia',
  updatedAt: null as never,
};
const mia: Person = { uid: 'mia', name: 'Mia', initial: 'M', dot: '#000', dotInk: '#fff', picture: MemberPicture.Letter, faceBg: '#000', listColors: DEFAULT_LOOK.listColors };
const leo: Person = { uid: 'leo', name: 'Leo', initial: 'L', dot: '#000', dotInk: '#000', picture: MemberPicture.Letter, faceBg: '#000', listColors: DEFAULT_LOOK.listColors };

const setup = async (overrides: Partial<React.ComponentProps<typeof MealListScreen>> = {}) => {
  const props = {
    meal,
    owner: mia,
    mine: true,
    canEdit: true,
    backLabel: 'Tue, Jan 12',
    onBack: jest.fn(),
    onRename: jest.fn(),
    onType: jest.fn(),
    onColor: jest.fn(),
    onAdd: jest.fn(),
    onToggle: jest.fn(),
    onRemove: jest.fn(),
    ...overrides,
  };
  await render(<MealListScreen {...props} />);
  return props;
};

const renderWithTypeNames = (props: React.ComponentProps<typeof MealListScreen>) =>
  render(
    <ShowTypeNames.Provider value={true}>
      <MealListScreen {...props} />
    </ShowTypeNames.Provider>,
  );

describe('MealListScreen', () => {
  beforeEach(() => setLanguageForTests('en'));
  afterEach(() => jest.useRealTimers());

  it('hints the type in an empty name when type names are on', async () => {
    const props = await setup({ meal: { ...meal, name: '' } });
    expect(screen.getByPlaceholderText('What’s the plan?')).toBeTruthy();
    await renderWithTypeNames(props);
    expect(screen.getByPlaceholderText('Self cook').props.value).toBe('');
  });

  it('lists items in the order they were added and ticks them', async () => {
    const { onToggle } = await setup();
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.map((b) => b.props.accessibilityLabel)).toEqual(['Cut the tofu', 'Fry the pork']);
    expect(boxes[0].props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(boxes[1]);
    expect(onToggle).toHaveBeenCalledWith('b', true);
  });

  it('adds and removes items', async () => {
    const { onAdd, onRemove } = await setup();
    await fireEvent.changeText(screen.getByLabelText('Add a to-do'), '  Slice the scallions ');
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(onAdd).toHaveBeenCalledWith('Slice the scallions');
    expect(screen.getByLabelText('Add a to-do').props.value).toBe('');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Cut the tofu' }));
    expect(onRemove).toHaveBeenCalledWith('a');
  });

  it('saves the name after a pause in typing', async () => {
    jest.useFakeTimers();
    const { onRename } = await setup();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Mapo tofu and rice');
    expect(onRename).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(700));
    expect(onRename).toHaveBeenCalledWith('Mapo tofu and rice');
  });

  it('changes the type from the badge', async () => {
    const { onType } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Change type, now Self cook' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Leftovers' }));
    expect(onType).toHaveBeenCalledWith(MealType.Leftovers);
  });

  it('lets you colour only your own meal', async () => {
    const { onColor } = await setup();
    await fireEvent.press(screen.getByRole('radio', { name: 'Mint' }));
    expect(onColor).toHaveBeenCalledWith(MealColor.Color3);
    await setup({ owner: leo, mine: false });
    expect(screen.queryByRole('radio', { name: 'Mint' })).toBeNull();
  });

  it('shows a viewer the list without ways to change it', async () => {
    await setup({ canEdit: false });
    expect(screen.getByRole('header', { name: 'Mapo tofu' })).toBeTruthy();
    expect(screen.queryByLabelText('Add a to-do')).toBeNull();
    expect(screen.queryByText('Delete list')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getAllByRole('checkbox')[0].props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('goes back, and has no delete button: a meal is deleted by swiping it off the day', async () => {
    const { onBack } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to Tue, Jan 12' }));
    expect(onBack).toHaveBeenCalled();
    expect(screen.queryByText('Delete list')).toBeNull();
  });
});
