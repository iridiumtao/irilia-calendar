import { COLOR1_FILL, DEFAULT_BACKGROUND, DEFAULT_LOOK, DEFAULT_MEMBER_COLORS, DEFAULT_MY_COLOR } from '../model/appearanceDefaults';
import { MealColor, MealType } from '../model/mealPlan';
import { colors, mealColorFill, mealTypeLook } from './theme';

// Colors people can change come from the one set of defaults, so the first screen draws what
// 「恢復原本樣子」 brings back. Fixed interface colors stay in theme.ts.
describe('theme', () => {
  it('draws color1 white and the other tints from the default look', () => {
    expect(mealColorFill).toEqual({ [MealColor.Color1]: COLOR1_FILL, ...DEFAULT_LOOK.listColors });
  });

  it('draws each meal type in its default color', () => {
    for (const type of Object.values(MealType)) {
      expect(mealTypeLook[type].line).toBe(DEFAULT_LOOK.types[type].color);
    }
  });

  it('uses the default background, my color and the first member color', () => {
    expect(colors.page).toBe(DEFAULT_BACKGROUND);
    expect(colors.me).toBe(DEFAULT_MY_COLOR);
    expect(colors.partner).toBe(DEFAULT_MEMBER_COLORS[0]);
  });
});
