import { fireEvent, render, screen } from '@testing-library/react-native';

import { Role, type Trip } from '../../model/mealPlan';
import { setLanguageForTests } from '../i18n';
import type { People, Person } from '../people';
import { NewTripButton } from './NewTripButton';
import { ShoppingScreen } from './ShoppingScreen';
import { TripListScreen } from './TripListScreen';
import type { Doc } from './trips';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const at = (ms: number) => ({ toMillis: () => ms }) as never;
const mia: Person = { uid: 'mia', name: 'Mia', initial: 'M', dot: '#000', dotInk: '#fff' };
const leo: Person = { uid: 'leo', name: 'Leo', initial: 'L', dot: '#000', dotInk: '#000' };
const people: People = { me: mia, partner: leo, myRole: Role.Owner, partnerRole: Role.Editor, canEdit: true };

const trip = (id: string, fields: Partial<Trip>): Doc<Trip> => ({
  id,
  ownerUid: 'mia',
  name: '',
  date: null,
  items: {},
  deletedAt: null,
  deletedBy: null,
  updatedBy: 'mia',
  updatedAt: null as never,
  ...fields,
});

describe('ShoppingScreen', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('shows your trips soonest first, then undated, and hides finished ones', async () => {
    const onOpenTrip = jest.fn();
    const trips = [
      trip('loose', { name: 'Costco' }),
      trip('late', {
        name: 'Market',
        date: '2027-01-20',
        items: { a: { text: 'Leeks', done: false, addedAt: at(1) } },
      }),
      trip('soon', { name: 'Corner shop', date: '2027-01-05' }),
      trip('done', { name: 'Bakery', date: '2027-01-02', items: { a: { text: 'Bread', done: true, addedAt: at(1) } } }),
      trip('leo', { ownerUid: 'leo', name: 'Hardware' }),
    ];
    await render(
      <ShoppingScreen
        people={people}
        trips={trips}
        bottomSpace={0}
        onOpenTrip={onOpenTrip}
        onDeleteTrip={jest.fn()}
        onOpenMembers={jest.fn()}
      />,
    );
    const labels = screen
      .getAllByRole('button')
      .map((b) => b.props.accessibilityLabel)
      .filter((l) => /^(Mia|Leo): /.test(l ?? ''));
    expect(labels).toEqual([
      expect.stringMatching(/^Mia: Corner shop, .*, Nothing to buy yet$/),
      expect.stringMatching(/^Mia: Market, .*, 1 to buy: Leeks$/),
      'Mia: Costco, No date yet, Nothing to buy yet',
      'Leo: Hardware, No date yet, Nothing to buy yet',
    ]);
    expect(screen.getByText('Leo’s trips')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Mia: Costco, No date yet, Nothing to buy yet'));
    expect(onOpenTrip).toHaveBeenCalledWith(expect.objectContaining({ id: 'loose' }));
  });

  it('tells you how to start when you have no trips', async () => {
    await render(
      <ShoppingScreen
        people={people}
        trips={[]}
        bottomSpace={0}
        onOpenTrip={jest.fn()}
        onDeleteTrip={jest.fn()}
        onOpenMembers={jest.fn()}
      />,
    );
    expect(screen.getByText('Nothing to shop for. Tap + to start a trip.')).toBeTruthy();
  });
});

describe('deleting and starting trips', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('offers screen readers a Delete action on each trip instead of the swipe', async () => {
    const onDeleteTrip = jest.fn();
    await render(
      <ShoppingScreen
        people={people}
        trips={[trip('a', { name: 'Costco' })]}
        bottomSpace={0}
        onOpenTrip={jest.fn()}
        onDeleteTrip={onDeleteTrip}
        onOpenMembers={jest.fn()}
      />,
    );
    // The swipe row is an ancestor of the trip's button and carries the Delete action.
    let swipe = screen.getByLabelText('Mia: Costco, No date yet, Nothing to buy yet');
    while (swipe.props.accessibilityActions?.[0]?.name !== 'delete') swipe = swipe.parent!;
    await fireEvent(swipe, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(onDeleteTrip).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
  });

  it('asks whose trip it is when there are two of you', async () => {
    const onStart = jest.fn();
    await render(<NewTripButton people={people} bottom={0} onStart={onStart} />);
    await fireEvent.press(screen.getByLabelText('New shopping trip'));
    expect(screen.getByText('Whose trip?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Leo’s trip'));
    expect(onStart).toHaveBeenCalledWith(leo);
    expect(screen.queryByText('Whose trip?')).toBeNull();
  });

  it('starts your own trip at once when you are alone', async () => {
    const onStart = jest.fn();
    await render(
      <NewTripButton
        people={{ me: mia, partner: null, myRole: Role.Owner, partnerRole: null, canEdit: true }}
        bottom={0}
        onStart={onStart}
      />,
    );
    await fireEvent.press(screen.getByLabelText('New shopping trip'));
    expect(onStart).toHaveBeenCalledWith(mia);
  });
});

describe('TripListScreen', () => {
  beforeEach(() => setLanguageForTests('en'));

  const setup = async (overrides: Partial<React.ComponentProps<typeof TripListScreen>> = {}) => {
    const props = {
      trip: trip('t', { name: 'Market', date: '2027-01-12' }),
      owner: mia,
      mine: true,
      canEdit: true,
      backLabel: 'Shopping',
      onBack: jest.fn(),
      onRename: jest.fn(),
      onDate: jest.fn(),
      onAdd: jest.fn(),
      onToggle: jest.fn(),
      onRemove: jest.fn(),
      onDelete: jest.fn(),
      ...overrides,
    };
    await render(<TripListScreen {...props} />);
    return props;
  };

  it('picks a date, or no date, from the date card', async () => {
    const { onDate } = await setup();
    await fireEvent.press(screen.getByLabelText(/^Trip date: /));
    expect(screen.getByLabelText('Choose a date')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/January 20/));
    expect(onDate).toHaveBeenCalledWith('2027-01-20');
    expect(screen.queryByLabelText('Choose a date')).toBeNull();

    await fireEvent.press(screen.getByLabelText(/^Trip date: /));
    await fireEvent.press(screen.getByText('No date yet'));
    expect(onDate).toHaveBeenLastCalledWith(null);
  });

  it('asks for a date when the trip has none, and adds things to buy', async () => {
    const { onAdd } = await setup({ trip: trip('t', {}) });
    expect(screen.getByLabelText('Add a date')).toBeTruthy();
    expect(screen.getByText('Nothing to buy yet.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Add something to buy'), ' Milk ');
    await fireEvent.press(screen.getByText('Add'));
    expect(onAdd).toHaveBeenCalledWith('Milk');
  });

  it('deletes the trip from the button at the top right', async () => {
    const { onDelete } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete trip' }));
    expect(onDelete).toHaveBeenCalled();
  });

  it('lets a viewer read the trip but not change it', async () => {
    await setup({ canEdit: false, owner: leo, mine: false });
    expect(screen.getByRole('header', { name: 'Market' })).toBeTruthy();
    expect(screen.queryByLabelText('Trip name')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete trip' })).toBeNull();
    expect(screen.getByLabelText(/^Trip date: /).props.accessibilityState).toMatchObject({ disabled: true });
  });
});
