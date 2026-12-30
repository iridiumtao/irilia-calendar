import { Directory, File, Paths } from 'expo-file-system';

// Choices that change only how this phone shows things, kept like the theme colours: one small
// JSON file per Firebase app and signed-in user, not synced.
export type PhonePrefs = {
  showTypeNames: boolean; // a plan with no name shows its type's name instead of nothing
};

export const DEFAULT_PREFS: PhonePrefs = { showTypeNames: false };

const safe = (part: string) => encodeURIComponent(part).replace(/\./g, '%2E');
const appDir = (appName: string) => new Directory(Paths.document, 'phonePrefs', safe(appName));

export function phonePrefsFile({ appName, uid }: { appName: string; uid: string }) {
  const file = () => new File(appDir(appName), safe(uid));
  return {
    read: (): PhonePrefs => {
      try {
        const f = file();
        if (!f.exists) return DEFAULT_PREFS;
        const data = JSON.parse(f.textSync());
        return { showTypeNames: data?.showTypeNames === true };
      } catch {
        return DEFAULT_PREFS;
      }
    },
    save: (prefs: PhonePrefs): void => {
      const dir = appDir(appName);
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      file().writeSync(JSON.stringify(prefs));
    },
  };
}
