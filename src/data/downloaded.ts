import { Directory, File, Paths } from 'expo-file-system';
import type { ListKind } from './context';

// Remembers on this phone that a calendar's meals or trips have been downloaded from the server
// at least once, so after an app restart while offline an empty day can still read as "nothing
// planned" rather than "not downloaded yet" (ADR-0001 S4.2). One empty file per user, calendar
// and list kind. expo-file-system already ships inside Expo, so this adds no native module.
//
// The files sit in the document directory, which the OS does not purge the way it can purge the
// cache directory. Sign-out clears them together with the Firestore cache (src/auth/signOut.ts).

export type DownloadedKey = { uid: string; calendarId: string; kind: ListKind };

const flagsDir = () => new Directory(Paths.document, 'downloaded');

// Ids are encoded so a slash or dot in one can never reach another file or folder.
const fileName = ({ uid, calendarId, kind }: DownloadedKey) =>
  [uid, calendarId, kind].map(encodeURIComponent).join('~').replace(/\./g, '%2E');

export function downloadedFlag(key: DownloadedKey) {
  const file = () => new File(flagsDir(), fileName(key));
  return {
    get: (): boolean => file().exists,
    set: (): void => {
      const dir = flagsDir();
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      const f = file();
      if (!f.exists) f.create();
    },
  };
}

// Forgets every flag on this phone, for every user and calendar.
export function clearDownloaded(): void {
  const dir = flagsDir();
  if (dir.exists) dir.delete();
}
