import type { MemberEntry } from '../calendar/calendarInfo';
import { DEFAULT_BACKGROUND, DEFAULT_MEMBER_COLORS, DEFAULT_MY_COLOR } from '../model/appearanceDefaults';
import type { HexColor } from '../model/mealPlan';
import { isHexColor } from './lookValues';

// Theme colors (ADR-0005): the background, your own color and the other members' colors. They change
// only what you see. personalSettings.ts keeps what you chose; this turns it into colors to draw.

// What the user chose; anything not chosen is null or missing and uses a default.
export type ThemeColors = {
  background: HexColor | null;
  members: Record<string, HexColor>; // by uid, your own included
};

export { DEFAULT_BACKGROUND, DEFAULT_MEMBER_COLORS, DEFAULT_MY_COLOR };

// The colors to draw: saved choices, else the defaults. Members without a saved color get the
// default palette in the order they joined (unknown join times last); you get DEFAULT_MY_COLOR.
export function resolveThemeColors(
  saved: ThemeColors,
  members: MemberEntry[],
  myUid: string,
): { background: HexColor; members: Record<string, HexColor> } {
  const others = members
    .filter((m) => m.uid !== myUid)
    .sort((a, b) => (a.joinedAt ?? Infinity) - (b.joinedAt ?? Infinity));
  const defaults: Record<string, HexColor> = { [myUid]: DEFAULT_MY_COLOR };
  others.forEach((m, i) => {
    defaults[m.uid] = DEFAULT_MEMBER_COLORS[i % DEFAULT_MEMBER_COLORS.length];
  });
  const chosen = (uid: string) => (isHexColor(saved.members[uid]) ? saved.members[uid] : defaults[uid]);
  return {
    background: isHexColor(saved.background) ? saved.background : DEFAULT_BACKGROUND,
    members: Object.fromEntries(Object.keys(defaults).map((uid) => [uid, chosen(uid)])),
  };
}
