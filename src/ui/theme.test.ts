import { COLOR1_FILL, DEFAULT_BACKGROUND, DEFAULT_LOOK, DEFAULT_MEMBER_COLORS, DEFAULT_MY_COLOR } from '../model/appearanceDefaults';
import { MealColor, MealType } from '../model/mealPlan';
import { applyBackground, backgroundColors, colors, mealColorFill, mealTypeLook } from './theme';
import { toHsl } from './settings/colorMath';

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

describe('colours drawn from the background', () => {
  afterEach(() => applyBackground(DEFAULT_BACKGROUND));

  it('are the design’s own with the default background #E8F3F1, as after Back to the original look', () => {
    expect(DEFAULT_BACKGROUND).toBe('#E8F3F1');
    applyBackground('#FFF4D6');
    applyBackground(DEFAULT_BACKGROUND);
    expect(colors).toMatchObject({
      page: '#E8F3F1',
      primary: '#4B635F',
      selected: '#D3E2DF',
      clothLine: '#96B1AC',
      glow: 'rgba(75, 99, 95, 0.55)',
    });
  });

  it('keep their relation to another background', () => {
    const [bh] = toHsl('#FFF4D6');
    const { primary, selected, clothLine } = backgroundColors('#FFF4D6');
    for (const c of [primary, selected, clothLine]) expect(Math.abs(toHsl(c)[0] - bh)).toBeLessThan(5);
    expect(toHsl(primary)[2]).toBeCloseTo(toHsl('#4B635F')[2], 2); // white text stays readable
    expect(toHsl(selected)[2]).toBeLessThan(toHsl('#FFF4D6')[2]); // the cloth a step darker
    expect(toHsl(clothLine)[2]).toBeLessThan(toHsl(selected)[2]);
  });

  it('make the cloth lighter on a dark background', () => {
    const { selected } = backgroundColors('#20302C');
    expect(toHsl(selected)[2]).toBeGreaterThan(toHsl('#20302C')[2]);
  });
});
