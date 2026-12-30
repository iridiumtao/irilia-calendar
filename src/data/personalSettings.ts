import { doc, onSnapshot, setDoc, type FirestoreError, type Unsubscribe } from '@react-native-firebase/firestore';
import type { HexColor } from '../model/mealPlan';
import type { CalendarContext } from './context';
import { isHexColor } from './lookValues';
import type { ThemeColors } from './themeColors';

// Personal settings (ADR-0005): everything that changes only what you see. One document per user,
// users/{uid}/settings/personal, which only they can read and write, so signing in on another phone
// brings the settings back. Add new settings of this kind to the same document.
//
// Writes merge field by field; the same field: the later write wins (ADR-0003). They settle when
// the server answers, so .catch() them rather than await them.

export type PersonalSettings = {
  theme: ThemeColors;
  showTypeNames: boolean; // a plan with no name shows its type's name instead of nothing
};

export const DEFAULT_PERSONAL_SETTINGS: PersonalSettings = {
  theme: { background: null, members: {} },
  showTypeNames: false,
};

type User = Pick<CalendarContext, 'db' | 'uid'>;

const settingsRef = ({ db, uid }: User) => doc(db, 'users', uid, 'settings', 'personal');

// merge: true writes only the given leaf fields, and also creates the document the first time.
const writeSettings = (user: User, fields: object) => setDoc(settingsRef(user), fields, { merge: true });

const notAColor = (value: string) => Promise.reject(new Error(`Not a #RRGGBB color: ${value}`));

export function setBackground(user: User, color: HexColor): Promise<void> {
  if (!isHexColor(color)) return notAColor(color);
  return writeSettings(user, { background: color.toUpperCase() });
}

export function setMemberColor(user: User, memberUid: string, color: HexColor): Promise<void> {
  if (!isHexColor(color)) return notAColor(color);
  return writeSettings(user, { members: { [memberUid]: color.toUpperCase() } });
}

export function setShowTypeNames(user: User, showTypeNames: boolean): Promise<void> {
  return writeSettings(user, { showTypeNames });
}

// Replaces all theme colors and leaves the other settings alone: nothing chosen for
// 「恢復原本樣子」, the earlier colors for its Undo. mergeFields replaces the whole members map,
// where merge: true would keep the colors not mentioned.
export function replaceThemeColors(user: User, { background, members }: ThemeColors): Promise<void> {
  return setDoc(settingsRef(user), { background, members }, { mergeFields: ['background', 'members'] });
}

// The settings to use, from the stored document (undefined when nothing was chosen yet). Rules do
// not check the values, so one that cannot be used reads as not chosen.
export function readPersonalSettings(data: unknown): PersonalSettings {
  const stored = (data ?? {}) as Record<string, unknown>;
  const members = Object.entries(stored.members ?? {}).filter((entry): entry is [string, HexColor] =>
    isHexColor(entry[1]),
  );
  return {
    theme: {
      background: isHexColor(stored.background) ? stored.background.toUpperCase() : null,
      members: Array.isArray(stored.members)
        ? {}
        : Object.fromEntries(members.map(([uid, color]) => [uid, color.toUpperCase()])),
    },
    showTypeNames: stored.showTypeNames === true,
  };
}

// Reports the settings from the cache when it has them, then each change, this phone's own included.
export function listenPersonalSettings(
  user: User,
  onChange: (settings: PersonalSettings) => void,
  onError: (error: FirestoreError) => void,
): Unsubscribe {
  return onSnapshot(settingsRef(user), (snapshot) => onChange(readPersonalSettings(snapshot.data())), onError);
}
