import {
  collection,
  doc,
  getDocFromCache,
  getDocsFromCache,
  type Firestore,
} from '@react-native-firebase/firestore';
import { Directory, File, Paths } from 'expo-file-system';
import { readCalendar } from '../calendar/calendarInfo';
import {
  createRemovedCalendarsStore,
  parseRemovedCalendarsState,
  type RemovedCalendar,
  type RemovedCalendarsState,
  type RemovedCalendarsStore,
  type RemovedMember,
} from '../calendar/removedCalendars';
import type { Item, Meal, Trip } from '../model/mealPlan';
import { visibleItems } from './items';
import { readLook, type Look } from './lookValues';

// Firestore and phone storage side of "removed from a calendar" (ADR-0004 被移出之後); the rules for
// what counts as a removal and when it is shown are in src/calendar/removedCalendars.ts.
//
// One small JSON file per Firebase app and user holds the calendar last opened and the removals. Sign-out
// clears it with the Firestore cache (src/auth/firebaseAuthService.ts): without the cache there is
// nothing left to show read-only.

// Ids are encoded so a slash or dot in one can never reach another file or folder.
const safe = (part: string) => encodeURIComponent(part).replace(/\./g, '%2E');
const appDir = (appName: string) => new Directory(Paths.document, 'removedCalendars', safe(appName));

export function removedCalendarsFile({ appName, uid }: { appName: string; uid: string }) {
  const file = () => new File(appDir(appName), safe(uid));
  return {
    // Nothing saved, or a file that cannot be read, reads as nothing known.
    read: (): RemovedCalendarsState => {
      const f = file();
      if (!f.exists) return { lastOpen: null, removed: [] };
      try {
        return parseRemovedCalendarsState(JSON.parse(f.textSync()));
      } catch {
        return { lastOpen: null, removed: [] };
      }
    },
    save: (state: RemovedCalendarsState): void => {
      const dir = appDir(appName);
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      file().writeSync(JSON.stringify(state));
    },
  };
}

// One store per Firebase app and user, shared by the calendar listener that records removals, the
// leave functions that note a leave, and useRemovedCalendars.
const stores = new Map<string, RemovedCalendarsStore>();

export function removedCalendarsFor(appName: string, uid: string): RemovedCalendarsStore {
  const key = `${appName}\n${uid}`;
  let store = stores.get(key);
  if (!store) {
    store = createRemovedCalendarsStore(removedCalendarsFile({ appName, uid }));
    stores.set(key, store);
  }
  return store;
}

// Forgets every removal of one Firebase app on this phone, for every user, with the cache on sign-out.
export function clearRemovedCalendars(appName: string): void {
  for (const key of [...stores.keys()]) if (key.startsWith(`${appName}\n`)) stores.delete(key);
  const dir = appDir(appName);
  if (dir.exists) dir.delete();
}

// The members as the calendar document lists them, for naming seats in the read-only view.
export const removedMembersOf = (data: unknown, uid: string): RemovedMember[] =>
  readCalendar(data, uid).members.map(({ uid: memberUid, name, joinedAt }) => ({ uid: memberUid, name, joinedAt }));

// watchMyCalendar reports the open calendar gone from the server's "calendars I belong to". A leave
// noted on this phone is not a removal; anything else is kept as an unseen, frozen removal, with the
// members last listed (the calendar document itself is usually out of the cache by now).
export function recordGoneCalendar(db: Firestore, uid: string, calendarId: string): void {
  const store = removedCalendarsFor(db.app.name, uid);
  if (store.takeLeaving(calendarId)) return;
  store.record(calendarId);
}

// What was downloaded of a calendar the user was removed from, read from this phone's cache only.
// Read once: no updates can arrive after the removal. Nothing here can be changed, so give the UI no
// CalendarContext for it and offer no edits, ticks or deletes.
export type ReadOnlyCalendar = {
  readOnly: true;
  calendarId: string;
  members: RemovedMember[]; // as last listed on this phone; may be empty
  meals: Array<Meal & { id: string }>; // not deleted; items without text left out
  trips: Array<Trip & { id: string }>;
  look: Look; // the defaults when the shared look is not in the cache
  // False when nothing of it is left on this phone (the system cleared the cache, or a reinstall).
  // Show that there is nothing to show; it is not an error and there is nothing to retry.
  downloaded: boolean;
};

type Listed = { items: Record<string, Item>; deletedAt?: unknown };

async function readCachedList<T extends Listed>(
  db: Firestore,
  calendarId: string,
  kind: 'meals' | 'trips',
): Promise<{ docs: Array<T & { id: string }>; cached: number }> {
  try {
    const snapshot = await getDocsFromCache(collection(db, 'calendars', calendarId, kind));
    const docs = snapshot.docs
      .map((d) => ({ data: d.data({ serverTimestamps: 'estimate' }) as T, id: d.id }))
      .filter(({ data }) => data.deletedAt == null)
      .map(({ data, id }) => ({ ...data, items: visibleItems(data.items), id }));
    return { docs, cached: snapshot.size };
  } catch (error) {
    console.warn(`Reading the cached ${kind} of a removed calendar failed`, error);
    return { docs: [], cached: 0 };
  }
}

export async function readRemovedCalendar(db: Firestore, removed: RemovedCalendar): Promise<ReadOnlyCalendar> {
  const { calendarId } = removed;
  const [meals, trips, look] = await Promise.all([
    readCachedList<Meal>(db, calendarId, 'meals'),
    readCachedList<Trip>(db, calendarId, 'trips'),
    getDocFromCache(doc(db, 'calendars', calendarId, 'settings', 'look')).then(
      (snapshot) => readLook(snapshot.data()),
      () => readLook(undefined),
    ),
  ]);
  return {
    readOnly: true,
    calendarId,
    members: removed.members,
    meals: meals.docs,
    trips: trips.docs,
    look,
    // Deleted documents count: the calendar was downloaded even if everything in it was deleted.
    downloaded: meals.cached + trips.cached > 0,
  };
}
