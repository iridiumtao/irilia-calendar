import { DEFAULT_MEMBER_NAME } from '../calendar/myCalendar';
import { MealType, MemberPicture, Role } from '../model/mealPlan';
import { setLanguageForTests } from './i18n';
import { buildPeople, faceBgOf, mealLabel, mealTitle, nameForOthers, typeName } from './people';

describe('mealTitle', () => {
  beforeEach(() => setLanguageForTests('en'));
  afterEach(() => delete typeName[MealType.Cook]);

  it('shows the name when there is one', () => {
    expect(mealTitle({ name: ' Curry ', type: MealType.Cook }, true)).toBe('Curry');
  });

  it('shows nothing for a plan with no name when type names are off', () => {
    expect(mealTitle({ name: '', type: MealType.Cook }, false)).toBe('');
    expect(mealTitle({ name: '', type: MealType.NotSure }, false)).toBe('');
  });

  it('shows the type name the calendar chose when type names are on', () => {
    expect(mealTitle({ name: '', type: MealType.NotSure }, true)).toBe('Not sure');
    typeName[MealType.Cook] = 'Home dinner';
    expect(mealTitle({ name: '', type: MealType.Cook }, true)).toBe('Home dinner');
  });

  it('reads the type once for screen readers', () => {
    expect(mealLabel('', 'Self cook')).toBe('Self cook');
    expect(mealLabel('Self cook', 'Self cook')).toBe('Self cook');
    expect(mealLabel('Curry', 'Self cook')).toBe('Curry, Self cook');
  });
});

describe('faceBgOf', () => {
  it('puts the initial on the colour and a picture on a pale tint of it', () => {
    expect(faceBgOf('#4B635F', MemberPicture.Letter)).toBe('#4B635F');
    expect(faceBgOf('#4B635F', MemberPicture.Komodo)).toBe('#C9D0CF');
  });
});

describe('buildPeople', () => {
  it('calls a guest “You”, not the placeholder name stored in their calendar', () => {
    setLanguageForTests('en');
    const guest = { uid: 'g', email: null, displayName: null, emailVerified: false, isGuest: true };
    const calendar = {
      ownerUid: 'g',
      myRole: Role.Owner,
      members: [{ uid: 'g', role: Role.Owner, name: '成員', joinedAt: 1, picture: MemberPicture.Letter }],
    };
    expect(buildPeople(calendar, guest).me.name).toBe('You');
    expect(buildPeople(calendar, { ...guest, isGuest: false }).me.name).toBe('成員');
  });

  // useMyNameInCalendar later replaces only the placeholder, so "You" would stay for good.
  it('gives a guest the placeholder name when joining, and anyone else their own', () => {
    const user = { uid: 'g', email: null, displayName: null, emailVerified: false, isGuest: true };
    expect(nameForOthers(user, buildPeople(null, user))).toBe(DEFAULT_MEMBER_NAME);
    const member = { ...user, displayName: 'Mia', isGuest: false };
    expect(nameForOthers(member, buildPeople(null, member))).toBe('Mia');
  });
});
