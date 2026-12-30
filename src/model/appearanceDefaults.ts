import { MealColor, MealIcon, MealType, type CalendarLook, type HexColor, type ListColor } from './mealPlan';

// The one set of default colors and icons for everything people can recolor (ADR-0004 外觀設定),
// from the design canvas "Meal plan app design" (Settings). The first screen, a stored look with
// missing fields, and 「恢復原本樣子」 all use these. Types and constants only, so the data layer and
// the UI can both import it. Fixed interface colors (buttons, lines, shadows) are not here: they stay
// the same whatever a member picks, and live in src/ui/theme.ts.

// The shared look: what calendars/{cid}/settings/look holds, without the authorship stamp.
export type Look = Pick<CalendarLook, 'types' | 'listColors'>;

// The tints members can recolor, in the order the settings page shows them.
export const LIST_COLORS: ListColor[] = [MealColor.Color2, MealColor.Color3, MealColor.Color4, MealColor.Color5];

// MealColor.Color1, a meal with no tint. Fixed: it is not part of the look.
export const COLOR1_FILL: HexColor = '#FFFFFF';

export const DEFAULT_LOOK: Look = {
  types: {
    [MealType.Cook]: { icon: MealIcon.ChefHat, color: '#6B3FA0' }, // the design's pot looked like a bug at calendar size
    [MealType.EatOut]: { icon: MealIcon.Fork, color: '#2A7D4E' },
    [MealType.Leftovers]: { icon: MealIcon.Container, color: '#DB4C93' },
    [MealType.NotSure]: { icon: MealIcon.Nose, color: '#A35A1F' },
  },
  listColors: {
    [MealColor.Color2]: '#CBE3F9',
    [MealColor.Color3]: '#BFEBD9',
    [MealColor.Color4]: '#FFD6BC',
    [MealColor.Color5]: '#DFD5F8',
  },
};

// Theme colors, kept on each phone (src/data/themeColors.ts).
export const DEFAULT_BACKGROUND: HexColor = '#E8F3F1';
export const DEFAULT_MY_COLOR: HexColor = '#4B635F';
// Other members, in the order they joined; the first is the design's partner color.
export const DEFAULT_MEMBER_COLORS: HexColor[] = [
  '#EACAEE', '#F2C230', '#BFE3C8', '#BFD9F5', '#F7B8A8', '#D9CFF5',
  '#FFD6A5', '#F5B5C8', '#A9DAD5', '#CCB1C5', '#E3D3B8', '#C9D5E0',
];
