import { Directory, File, Paths } from 'expo-file-system';
import type { ListKind } from './context';

// Remembers on this phone when a calendar's meals or trips were last in sync with the server, so
// after an app restart (even offline) the sync-status bar can say how old the view is, and an
// empty day can read as "nothing planned" rather than "not downloaded yet" (ADR-0001 S4.2).
// One small text file per Firebase app, user, calendar and list kind, holding an ISO time.
// expo-file-system already ships inside Expo, so this adds no native module.
//
// The files sit in the document directory, which the OS does not purge the way it can purge the
// cache directory. Sign-out clears the signed-out Firebase app's files together with its Firestore
// cache (src/auth/signOut.ts). The Firebase app is part of the path because emulator mode runs on
// its own app, and signing out there must not touch the real account's times.

export type SyncTimeKey = { appName: string; uid: string; calendarId: string; kind: ListKind };

// Ids are encoded so a slash or dot in one can never reach another file or folder.
const safe = (part: string) => encodeURIComponent(part).replace(/\./g, '%2E');

const appDir = (appName: string) => new Directory(Paths.document, 'lastSynced', safe(appName));

export function syncTimeFile({ appName, uid, calendarId, kind }: SyncTimeKey) {
  const file = () => new File(appDir(appName), [uid, calendarId, kind].map(safe).join('~'));
  return {
    // Null when never saved, or when the file holds something that is not a time.
    read: (): Date | null => {
      const f = file();
      if (!f.exists) return null;
      const date = new Date(f.textSync());
      return Number.isNaN(date.getTime()) ? null : date;
    },
    save: (date: Date): void => {
      const dir = appDir(appName);
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      file().writeSync(Number.isNaN(date.getTime()) ? '' : date.toISOString());
    },
  };
}

// Forgets every saved time of one Firebase app on this phone, for every user and calendar.
export function clearSyncTimes(appName: string): void {
  const dir = appDir(appName);
  if (dir.exists) dir.delete();
}
