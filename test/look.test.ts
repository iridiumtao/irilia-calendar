/// <reference types="node" />
// The shared look in calendars/{cid}/settings/look (ADR-0004 外觀設定): the data layer against the
// emulator, and Security Rules: owners and editors may change it, viewers and strangers may not,
// and icons must be MealIcon values.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import type { Firestore } from '@react-native-firebase/firestore';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { CalendarContext } from '../src/data/context';
import {
  DEFAULT_LOOK,
  listenLook,
  replaceLook,
  resetLook,
  setListColor,
  setTypeColor,
  setTypeName,
  setTypeIcon,
  type Look,
} from '../src/data/look';
import { can } from '../src/calendar/permissions';
import { MealColor, MealIcon, MealType, Role } from '../src/model/mealPlan';

const OWNER = 'owner';
const EDITOR = 'editor';
const VIEWER = 'viewer';
const STRANGER = 'stranger';

let env: RulesTestEnvironment;
let calendarId = '';
let n = 0;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-irilia-test',
    firestore: {
      host: '127.0.0.1',
      port: 8380,
      rules: readFileSync(path.resolve(__dirname, '../firestore.rules'), 'utf8'),
    },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  calendarId = `cal${++n}`;
  const member = (role: string, joined: number) => ({ role, name: role, joinedAt: new Date(joined) });
  await env.withSecurityRulesDisabled(async (admin) => {
    await setDoc(doc(admin.firestore(), 'calendars', calendarId), {
      ownerUid: OWNER,
      memberUids: [OWNER, EDITOR, VIEWER],
      members: { [OWNER]: member('owner', 1000), [EDITOR]: member('editor', 2000), [VIEWER]: member('viewer', 3000) },
    });
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const as = (uid: string): CalendarContext => ({ db: db(uid), calendarId, uid });
const lookRef = (uid: string, id = 'look') =>
  doc(env.authenticatedContext(uid).firestore(), 'calendars', calendarId, 'settings', id);

async function stored() {
  let data: Record<string, any> | undefined;
  await env.withSecurityRulesDisabled(async (admin) => {
    data = (await getDoc(doc(admin.firestore(), 'calendars', calendarId, 'settings', 'look'))).data();
  });
  return data;
}

// Resolves with the first look the listener reports from the server.
function serverLook(uid: string) {
  return new Promise<Look>((resolve, reject) => {
    const stop = listenLook(
      as(uid),
      (listing) => {
        if (!listing.fromServer) return;
        stop();
        resolve(listing.look);
      },
      (error) => {
        stop();
        reject(error);
      },
    );
  });
}

describe('data layer', () => {
  it('reports the built-in look while nobody has changed it, to every member', async () => {
    await expect(serverLook(VIEWER)).resolves.toEqual(DEFAULT_LOOK);
  });

  it('changes one type and keeps what another member changed', async () => {
    await setTypeColor(as(OWNER), MealType.Cook, '#2f6fb5');
    await setTypeIcon(as(EDITOR), DEFAULT_LOOK, MealType.EatOut, MealIcon.Pizza);
    const look = await serverLook(VIEWER);
    expect(look.types[MealType.Cook]).toEqual({ icon: DEFAULT_LOOK.types[MealType.Cook].icon, color: '#2F6FB5' });
    expect(look.types[MealType.EatOut]).toEqual({
      icon: MealIcon.Pizza,
      color: DEFAULT_LOOK.types[MealType.EatOut].color,
    });
    expect((await stored())?.updatedBy).toBe(EDITOR);
  });

  it('swaps icons when picking one another type uses', async () => {
    const taken = DEFAULT_LOOK.types[MealType.Leftovers].icon;
    await setTypeIcon(as(OWNER), DEFAULT_LOOK, MealType.Cook, taken);
    const look = await serverLook(OWNER);
    expect(look.types[MealType.Cook].icon).toBe(taken);
    expect(look.types[MealType.Leftovers].icon).toBe(DEFAULT_LOOK.types[MealType.Cook].icon);
  });

  it('renames a type for everyone, and an empty name goes back to the default', async () => {
    await setTypeName(as(EDITOR), MealType.EatOut, '  Takeout ');
    expect((await serverLook(VIEWER)).types[MealType.EatOut].name).toBe('Takeout');
    await setTypeName(as(OWNER), MealType.EatOut, '');
    expect((await serverLook(VIEWER)).types[MealType.EatOut].name).toBeUndefined();
  });

  it('restores the full shared look with its custom names and exact icon assignments', async () => {
    const ctx = as(OWNER);
    await setTypeIcon(ctx, DEFAULT_LOOK, MealType.Cook, MealIcon.Pizza);
    await setTypeIcon(ctx, await serverLook(OWNER), MealType.EatOut, MealIcon.ChefHat);
    await setTypeName(ctx, MealType.EatOut, 'Takeout');
    await setTypeColor(ctx, MealType.Cook, '#123ABC');
    await setListColor(ctx, MealColor.Color2, '#FBE7A1');
    const before = await serverLook(OWNER);

    await resetLook(ctx);
    expect(await serverLook(VIEWER)).toEqual(DEFAULT_LOOK);
    await replaceLook(ctx, before);

    expect(await serverLook(VIEWER)).toEqual(before);
  });

  it('changes a list color', async () => {
    await setListColor(as(EDITOR), MealColor.Color2, '#FBE7A1');
    expect((await serverLook(OWNER)).listColors[MealColor.Color2]).toBe('#FBE7A1');
  });

  it('refuses something that is not a #RRGGBB color without writing', async () => {
    await expect(setListColor(as(OWNER), MealColor.Color2, 'yellow')).rejects.toThrow();
    expect(await stored()).toBeUndefined();
  });

  it('goes back to the original look', async () => {
    await setTypeColor(as(OWNER), MealType.Cook, '#000000');
    await setListColor(as(OWNER), MealColor.Color5, '#000000');
    await resetLook(as(EDITOR));
    expect(await serverLook(OWNER)).toEqual(DEFAULT_LOOK);
  });
});

describe('Security Rules', () => {
  it('lets owners and editors change the look', async () => {
    await assertSucceeds(setTypeColor(as(OWNER), MealType.Cook, '#111111'));
    await assertSucceeds(setTypeColor(as(EDITOR), MealType.Cook, '#222222'));
  });

  it('lets viewers read it but not change it', async () => {
    await setTypeColor(as(OWNER), MealType.Cook, '#111111');
    await assertSucceeds(getDoc(lookRef(VIEWER)));
    await assertFails(setTypeColor(as(VIEWER), MealType.Cook, '#333333'));
    await assertFails(resetLook(as(VIEWER)));
  });

  it('keeps strangers out', async () => {
    await setTypeColor(as(OWNER), MealType.Cook, '#111111');
    await assertFails(getDoc(lookRef(STRANGER)));
    await assertFails(setTypeColor(as(STRANGER), MealType.Cook, '#333333'));
  });

  it("agrees with can(role, 'editLook')", async () => {
    const cases: Array<[string, Role | null]> = [
      [OWNER, Role.Owner],
      [EDITOR, Role.Editor],
      [VIEWER, Role.Viewer],
      [STRANGER, null],
    ];
    for (const [uid, role] of cases) {
      const write = setTypeColor(as(uid), MealType.Cook, '#123456');
      await (can(role, 'editLook') ? assertSucceeds(write) : assertFails(write));
    }
  });

  it('accepts only MealIcon values and meal types', async () => {
    const write = (data: object) =>
      setDoc(lookRef(OWNER), { ...data, updatedBy: OWNER, updatedAt: serverTimestamp() }, { merge: true });
    await assertFails(write({ types: { [MealType.Cook]: { icon: 'rocket' } } }));
    await assertFails(write({ types: { brunch: { icon: MealIcon.Pot } } }));
    await assertFails(write({ types: { [MealType.Cook]: { name: 'x'.repeat(31) } } }));
    await assertFails(write({ types: { [MealType.Cook]: { name: 7 } } }));
    await assertSucceeds(write({ types: { [MealType.Cook]: { name: 'Home cooking' } } }));
    await assertFails(write({ listColors: { [MealColor.Color1]: '#000000' } }));
    await assertSucceeds(write({ types: { [MealType.Cook]: { icon: MealIcon.Heart } } }));
  });

  it('needs the authorship stamp, allows only the look document, and no delete', async () => {
    await assertFails(setDoc(lookRef(OWNER), { types: {} }, { merge: true }));
    await assertFails(setDoc(lookRef(OWNER, 'other'), { updatedBy: OWNER, updatedAt: serverTimestamp() }));
    await resetLook(as(OWNER));
    await assertFails(deleteDoc(lookRef(OWNER)));
  });
});
