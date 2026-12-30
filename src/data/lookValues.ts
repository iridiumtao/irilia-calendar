import { MealColor, MealIcon, MealType, type CalendarLook, type HexColor, type ListColor } from '../model/mealPlan';

// The shared look's values and defaults (ADR-0004 外觀設定). No Firebase here; look.ts reads and
// writes calendars/{cid}/settings/look.

export type Look = Pick<CalendarLook, 'types' | 'listColors'>;

// The tints members can recolor, in the order the settings page shows them. Color1 is white.
export const LIST_COLORS: ListColor[] = [MealColor.Color2, MealColor.Color3, MealColor.Color4, MealColor.Color5];

export const WHITE: HexColor = '#FFFFFF';

// From the design canvas "Meal plan app design" (Settings).
export const DEFAULT_LOOK: Look = {
  types: {
    [MealType.Cook]: { icon: MealIcon.Pot, color: '#6B3FA0' },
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

export const isHexColor = (value: unknown): value is HexColor =>
  typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value);

const ICONS = new Set<string>(Object.values(MealIcon));
const isMap = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// The look to draw, from the stored document (undefined when nobody has changed it yet). Each field
// that is missing or cannot be drawn (Rules check only icons) falls back to its default.
export function readLook(data: unknown): Look {
  const stored = isMap(data) ? data : {};
  const types = isMap(stored.types) ? stored.types : {};
  const listColors = isMap(stored.listColors) ? stored.listColors : {};
  const look: Look = {
    types: { ...DEFAULT_LOOK.types },
    listColors: { ...DEFAULT_LOOK.listColors },
  };
  for (const type of Object.values(MealType)) {
    const saved = isMap(types[type]) ? types[type] : {};
    look.types[type] = {
      icon: typeof saved.icon === 'string' && ICONS.has(saved.icon) ? (saved.icon as MealIcon) : DEFAULT_LOOK.types[type].icon,
      color: isHexColor(saved.color) ? saved.color.toUpperCase() : DEFAULT_LOOK.types[type].color,
    };
  }
  for (const color of LIST_COLORS) {
    const saved = listColors[color];
    if (isHexColor(saved)) look.listColors[color] = saved.toUpperCase();
  }
  return look;
}

// A meal's background: Color1 is white, the others come from the look.
export const listColorHex = (look: Look, color: MealColor): HexColor =>
  color === MealColor.Color1 ? WHITE : look.listColors[color];

// The icon fields to write when `type` picks `icon`: icons stay unique, so a type already using it
// takes `type`'s current icon in the same write. Two members swapping offline at once can still
// leave two types with one icon; it draws fine and another swap fixes it (accepted in ADR-0004).
export function iconChange(look: Look, type: MealType, icon: MealIcon): Partial<Record<MealType, { icon: MealIcon }>> {
  const current = look.types[type].icon;
  if (current === icon) return {};
  const other = Object.values(MealType).find((t) => t !== type && look.types[t].icon === icon);
  return { [type]: { icon }, ...(other ? { [other]: { icon: current } } : {}) };
}

