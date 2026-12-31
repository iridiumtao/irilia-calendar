import { fireEvent, render, screen } from '@testing-library/react-native';

import { DEFAULT_BACKGROUND, DEFAULT_LOOK } from '../../model/appearanceDefaults';
import { MealColor, MealIcon, MealType, Role, type Meal, type Trip, MemberPicture } from '../../model/mealPlan';
import { setLanguageForTests } from '../i18n';
import type { People } from '../people';
import { CalendarScreen } from './CalendarScreen';

// Only mealId is used from the data layer here; the native module cannot load in Jest.
jest.mock('@react-native-firebase/firestore', () => ({}));

const stamp = { deletedAt: null, deletedBy: null, updatedBy: 'mia', updatedAt: null as never };
const meal = (date: string, ownerUid: string, type: MealType, name: string, done = false): Meal & { id: string } => ({
  id: `${date}_${ownerUid}`,
  date,
  ownerUid,
  type,
  name,
  backgroundColor: MealColor.Color1,
  items: { a: { text: 'Step', done, addedAt: null as never } },
  ...stamp,
});
const trip = (id: string, ownerUid: string, name: string, date: string | null): Trip & { id: string } => ({
  id,
  ownerUid,
  name,
  date,
  items: {},
  ...stamp,
});

const people = (canEdit = true): People => ({
  myRole: canEdit ? Role.Owner : Role.Viewer,
  partnerRole: Role.Editor,
  me: { uid: 'mia', name: 'Mia', initial: 'M', dot: '#000', dotInk: '#fff', picture: MemberPicture.Letter, faceBg: '#000', listColors: DEFAULT_LOOK.listColors },
  partner: { uid: 'leo', name: 'Leo', initial: 'L', dot: '#000', dotInk: '#000', picture: MemberPicture.Letter, faceBg: '#000', listColors: DEFAULT_LOOK.listColors },
  canEdit,
});

const setup = async (overrides: Partial<React.ComponentProps<typeof CalendarScreen>> = {}) => {
  const props = {
    today: '2027-01-05',
    look: DEFAULT_LOOK,
    background: DEFAULT_BACKGROUND,
    people: people(),
    meals: [
      meal('2027-01-01', 'mia', MealType.Cook, 'Tofu noodle soup', true),
      meal('2027-01-01', 'leo', MealType.Leftovers, 'Sunday curry'),
      meal('2027-01-05', 'mia', MealType.EatOut, 'Thai place'),
    ],
    trips: [trip('t1', 'mia', 'Weekly shop', '2027-01-01'), trip('t2', 'leo', '', null)],
    bottomSpace: 0,
    onPickDay: jest.fn(),
    onOpenMeal: jest.fn(),
    onOpenMembers: jest.fn(),
    onOpenTrip: jest.fn(),
    header: null,
    ...overrides,
  };
  const { rerender } = await render(<CalendarScreen {...props} />);
  return { ...props, rerender };
};

describe('CalendarScreen', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('describes each day for screen readers', async () => {
    await setup();
    expect(
      screen.getByLabelText(
        'Friday, January 1, Mia: Tofu noodle soup, Self cook, done, Leo: Sunday curry, Leftovers, list: Weekly shop',
      ),
    ).toBeTruthy();
  });

  it('updates the month and day card when only the shared look changes', async () => {
    const { rerender, ...props } = await setup();
    expect(screen.getByRole('button', { name: 'Mia: Thai place, Eat out' })).toBeTruthy();
    const look = {
      ...DEFAULT_LOOK,
      types: {
        ...DEFAULT_LOOK.types,
        [MealType.EatOut]: { icon: MealIcon.Pizza, color: '#123ABC', name: 'Takeout' },
      },
    };

    await rerender(<CalendarScreen {...props} look={look} />);
    expect(screen.getByRole('button', { name: 'Mia: Thai place, Takeout' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Tuesday, January 5, Mia: Thai place, Takeout/ })).toBeTruthy();
  });

  it('opens a day when it is tapped', async () => {
    const { onPickDay } = await setup();
    await fireEvent.press(screen.getByLabelText(/^Tuesday, January 12/));
    expect(onPickDay).toHaveBeenCalledWith('2027-01-12');
  });

  it('shows today’s meals and invites planning the empty one', async () => {
    const { onOpenMeal } = await setup();
    expect(screen.getByText('Thai place')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Leo: Plan Leo’s day' }));
    expect(onOpenMeal).toHaveBeenCalledWith('2027-01-05', expect.objectContaining({ uid: 'leo' }));
  });

  it('does not invite viewers to plan', async () => {
    await setup({ people: people(false) });
    expect(screen.queryByText('Plan Leo’s day')).toBeNull();
    expect(screen.getByText('No plan yet')).toBeTruthy();
  });

  it('moves between months', async () => {
    await setup();
    expect(screen.getByRole('header', { name: 'January' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('header', { name: 'February' })).toBeTruthy();
  });

  it('offers a way back to today only when away from it', async () => {
    await setup();
    expect(screen.queryByRole('button', { name: 'Go to today' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Go to today' }));
    expect(screen.getByRole('header', { name: 'January' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Go to today' })).toBeNull();
  });

  it('moves the day card between days, following into the next month', async () => {
    const { onOpenMeal } = await setup({ today: '2027-01-31' });
    const heading = () => screen.getByRole('adjustable');
    await fireEvent(heading(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(heading().props.accessibilityLabel).toBe('Tomorrow, Mon, Feb 1');
    expect(screen.getByRole('header', { name: 'February' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Mia: Plan your day' }));
    expect(onOpenMeal).toHaveBeenCalledWith('2027-02-01', expect.objectContaining({ uid: 'mia' }));
    await fireEvent(heading(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    await fireEvent(heading(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(heading().props.accessibilityLabel).toBe('Yesterday, Sat, Jan 30');
  });

  it('shows the day’s lists in a card under the day card, and opens them', async () => {
    const { onOpenTrip } = await setup();
    expect(screen.queryByRole('button', { name: 'Mia: Weekly shop' })).toBeNull();
    await fireEvent.press(screen.getByLabelText(/^Friday, January 1,/));
    await fireEvent.press(screen.getByRole('button', { name: 'Mia: Weekly shop' }));
    expect(onOpenTrip).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }));
  });

  it('shows a tapped day on the day card', async () => {
    await setup();
    await fireEvent.press(screen.getByLabelText(/^Friday, January 1,/));
    expect(screen.getByRole('adjustable').props.accessibilityLabel).toBe('Friday, Fri, Jan 1');
    expect(screen.getByText('Tofu noodle soup')).toBeTruthy();
  });
});
