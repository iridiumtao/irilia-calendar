import { Directory, File, Paths } from 'expo-file-system';
import type { MemberEntry } from '../calendar/calendarInfo';
import type { HexColor } from '../model/mealPlan';
import { isHexColor } from './lookValues';

// Theme colors (ADR-0004 外觀設定): the background, your own color and the other members' colors.
// They change only what you see, so they stay on this phone, one small JSON file per Firebase app
// and signed-in user, and are not synced. A new phone or a reinstall starts from the defaults again
// (accepted in ADR-0004). They are kept across sign-out, since they hold nothing private.

// What the user chose; anything not chosen is null or missing and uses a default.
export type ThemeColors = {
  background: HexColor | null;
  members: Record<string, HexColor>; // by uid, your own included
};

// From the design canvas "Meal plan app design" (Settings).
export const DEFAULT_BACKGROUND: HexColor = '#E8F3F1';
export const DEFAULT_MY_COLOR: HexColor = '#4B635F';
// Other members, in the order they joined; the first is the design's partner color.
export const DEFAULT_MEMBER_COLORS: HexColor[] = [
  '#EACAEE', '#F2C230', '#BFE3C8', '#BFD9F5', '#F7B8A8', '#D9CFF5',
  '#FFD6A5', '#F5B5C8', '#A9DAD5', '#CCB1C5', '#E3D3B8', '#C9D5E0',
];

const EMPTY: ThemeColors = { background: null, members: {} };

// Ids are encoded so a slash or dot in one can never reach another file or folder.
const safe = (part: string) => encodeURIComponent(part).replace(/\./g, '%2E');
const appDir = (appName: string) => new Directory(Paths.document, 'themeColors', safe(appName));

export function themeColorsFile({ appName, uid }: { appName: string; uid: string }) {
  const file = () => new File(appDir(appName), safe(uid));
  return {
    // Nothing saved, or a file that cannot be read, reads as nothing chosen.
    read: (): ThemeColors => {
      const f = file();
      if (!f.exists) return EMPTY;
      try {
        const data = JSON.parse(f.textSync());
        const members = typeof data?.members === 'object' && data.members !== null ? data.members : {};
        return {
          background: isHexColor(data?.background) ? data.background : null,
          members: Object.fromEntries(Object.entries(members).filter(([, c]) => isHexColor(c))) as Record<string, HexColor>,
        };
      } catch {
        return EMPTY;
      }
    },
    save: (colors: ThemeColors): void => {
      const dir = appDir(appName);
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      file().writeSync(JSON.stringify(colors));
    },
    // 「恢復原本樣子」 for the theme part.
    clear: (): void => {
      const f = file();
      if (f.exists) f.delete();
    },
  };
}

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
