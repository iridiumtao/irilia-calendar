import { MealType } from '../model/mealPlan';
import { setLanguageForTests } from './i18n';
import { mealLabel, mealTitle, typeName } from './people';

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
