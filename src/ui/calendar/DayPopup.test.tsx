import { DEFAULT_LOOK } from '../../model/appearanceDefaults';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { MealColor, MealType, Role, type Meal, type Trip, MemberPicture } from '../../model/mealPlan';
import { setLanguageForTests } from '../i18n';
import type { People } from '../people';
import { DayPopup } from './DayPopup';
import type { DayData } from './MonthGrid';

const stamp = {
  deletedAt: null,
  deletedBy: null,
  updatedBy: 'mia',
  updatedAt: null as never,
};
const meal = (ownerUid: string, type: MealType, name: string): Meal & { id: string } => ({
  id: `2027-01-12_${ownerUid}`,
  date: '2027-01-12',
  ownerUid,
  type,
  name,
  backgroundColor: MealColor.Color1,
  items: {},
  ...stamp,
});
const trip = (id: string, ownerUid: string, name: string): Trip & { id: string } => ({
  id,
  ownerUid,
  name,
  date: '2027-01-12',
  items: {},
  ...stamp,
});

const people = (canEdit = true): People => ({
  myRole: canEdit ? Role.Owner : Role.Viewer,
  partnerRole: Role.Editor,
  me: { uid: 'mia', name: 'Mia', initial: 'M', dot: '#000', dotInk: '#fff', picture: MemberPicture.Letter, faceBg: '#000', listColors: DEFAULT_LOOK.listColors },
  partner: {
    uid: 'leo',
    name: 'Leo',
    initial: 'L',
    dot: '#000',
    dotInk: '#000',
    picture: MemberPicture.Letter,
    faceBg: '#000',
    listColors: DEFAULT_LOOK.listColors,
  },
  canEdit,
});

const empty: DayData = { myTrips: [], theirTrips: [] };

const setup = async (data: DayData, canEdit = true) => {
  const props = {
    day: '2027-01-12',
    people: people(canEdit),
    data,
    onClose: jest.fn(),
    onPlan: jest.fn(),
    onOpenMeal: jest.fn(),
    onDeleteMeal: jest.fn(),
    onColor: jest.fn(),
    onOpenTrip: jest.fn(),
  };
  await render(<DayPopup {...props} />);
  return props;
};

describe('DayPopup', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('lets an editor plan both meals on an empty day', async () => {
    const { onPlan } = await setup(empty);
    expect(screen.getByRole('header', { name: /Jan 12/ })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Plan your day: Self cook' }));
    expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ uid: 'mia' }), MealType.Cook);
    await fireEvent.press(screen.getByRole('button', { name: 'Plan Leo’s day: Leftovers' }));
    expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ uid: 'leo' }), MealType.Leftovers);
  });

  it('shows the day’s meals and trips and opens them', async () => {
    const mine = meal('mia', MealType.EatOut, 'Thai place');
    const shop = trip('t1', 'leo', 'Asian market');
    const { onOpenMeal, onOpenTrip } = await setup({
      mine,
      theirs: meal('leo', MealType.Cook, ''),
      myTrips: [],
      theirTrips: [shop],
    });
    expect(screen.queryByText('Plan your day')).toBeNull();
    expect(screen.getByRole('button', { name: 'Leo: Self cook' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Mia: Thai place, Eat out' }));
    expect(onOpenMeal).toHaveBeenCalledWith(mine);
    await fireEvent.press(screen.getByRole('button', { name: 'Leo: Asian market, To-Dos' }));
    expect(onOpenTrip).toHaveBeenCalledWith(shop);
  });

  it('deletes a meal through the screen reader action that stands for the swipe', async () => {
    const mine = meal('mia', MealType.EatOut, 'Thai place');
    const { onDeleteMeal } = await setup({ ...empty, mine });
    const card = screen.getByRole('button', { name: 'Mia: Thai place, Eat out' });
    expect(card.props.accessibilityActions).toEqual([{ name: 'delete', label: 'Delete plan: Mia' }]);
    await fireEvent(card, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(onDeleteMeal).toHaveBeenCalledWith(mine);
  });

  it('changes the day’s colour from the date', async () => {
    const mine = meal('mia', MealType.EatOut, 'Thai place');
    const { onColor } = await setup({ ...empty, mine });
    await fireEvent.press(screen.getByRole('button', { name: /Jan 12, Background color/ }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Mint' }));
    expect(onColor).toHaveBeenCalledWith(mine, MealColor.Color3);
    expect(screen.queryByRole('radio', { name: 'Mint' })).toBeNull();
  });

  it('offers no colours on a day you have not planned', async () => {
    await setup(empty);
    expect(screen.queryByRole('button', { name: /Background color/ })).toBeNull();
  });

  it('does not let a viewer delete a meal', async () => {
    await setup({ ...empty, mine: meal('mia', MealType.Cook, 'Mapo tofu') }, false);
    expect(screen.getByRole('button', { name: /^Mia: Mapo tofu/ }).props.accessibilityActions).toBeUndefined();
  });

  it('offers viewers nothing to plan', async () => {
    await setup(empty, false);
    expect(screen.getByText('Nothing planned for this day.')).toBeTruthy();
    expect(screen.queryByText('Plan your day')).toBeNull();
  });

  it('tells a viewer when the partner has not planned', async () => {
    await setup({ ...empty, mine: meal('mia', MealType.Cook, 'Mapo tofu') }, false);
    expect(screen.getByText('Leo hasn’t planned yet')).toBeTruthy();
  });

  it('closes from the close button', async () => {
    const { onClose } = await setup(empty);
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});
