import { MealColor, MealIcon, MealType } from '../model/mealPlan';
import { DEFAULT_LOOK, iconChange, isHexColor, listColorHex, readLook } from './lookValues';

describe('readLook', () => {
  it('is the built-in look when the document does not exist', () => {
    expect(readLook(undefined)).toEqual(DEFAULT_LOOK);
  });

  it('takes each saved field and fills the rest from the defaults', () => {
    const look = readLook({
      types: { [MealType.Cook]: { icon: MealIcon.Pan } },
      listColors: { [MealColor.Color3]: '#123456' },
    });
    expect(look.types[MealType.Cook]).toEqual({ icon: MealIcon.Pan, color: DEFAULT_LOOK.types[MealType.Cook].color });
    expect(look.types[MealType.EatOut]).toEqual(DEFAULT_LOOK.types[MealType.EatOut]);
    expect(look.listColors[MealColor.Color3]).toBe('#123456');
    expect(look.listColors[MealColor.Color2]).toBe(DEFAULT_LOOK.listColors[MealColor.Color2]);
  });

  it('ignores values it cannot draw', () => {
    const look = readLook({
      types: { [MealType.Cook]: { icon: 'rocket', color: 'purple' }, [MealType.EatOut]: 'x' },
      listColors: { [MealColor.Color2]: 42 },
    });
    expect(look).toEqual(DEFAULT_LOOK);
  });
});

describe('iconChange', () => {
  it('sets only that type when no other type uses the icon', () => {
    expect(iconChange(DEFAULT_LOOK, MealType.Cook, MealIcon.Pan)).toEqual({ [MealType.Cook]: { icon: MealIcon.Pan } });
  });

  it('swaps with the type that already uses the icon', () => {
    const used = DEFAULT_LOOK.types[MealType.EatOut].icon;
    const mine = DEFAULT_LOOK.types[MealType.Cook].icon;
    expect(iconChange(DEFAULT_LOOK, MealType.Cook, used)).toEqual({
      [MealType.Cook]: { icon: used },
      [MealType.EatOut]: { icon: mine },
    });
  });

  it('changes nothing when the type already has the icon', () => {
    expect(iconChange(DEFAULT_LOOK, MealType.Cook, DEFAULT_LOOK.types[MealType.Cook].icon)).toEqual({});
  });
});

describe('colors', () => {
  it('accepts #RRGGBB only', () => {
    expect(isHexColor('#4b635F')).toBe(true);
    expect(isHexColor('4B635F')).toBe(false);
    expect(isHexColor('#FFF')).toBe(false);
  });

  it('draws color1 white and the others from the look', () => {
    expect(listColorHex(DEFAULT_LOOK, MealColor.Color1)).toBe('#FFFFFF');
    expect(listColorHex(DEFAULT_LOOK, MealColor.Color4)).toBe(DEFAULT_LOOK.listColors[MealColor.Color4]);
  });

  it('default icons are all different', () => {
    const icons = Object.values(DEFAULT_LOOK.types).map((t) => t.icon);
    expect(new Set(icons).size).toBe(icons.length);
  });
});
