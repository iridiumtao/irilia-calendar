/// <reference types="node" />
// Personal settings in users/{uid}/settings/personal (ADR-0005): the data layer against the
// emulator, and Security Rules: only the user themselves may read or write them.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import type { Firestore } from '@react-native-firebase/firestore';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import {
  DEFAULT_PERSONAL_SETTINGS,
  listenPersonalSettings,
  replaceThemeColors,
  setBackground,
  setMemberColor,
  setShowTypeNames,
  type PersonalSettings,
} from '../src/data/personalSettings';

const ME = 'mia';
const OTHER = 'leo';

let env: RulesTestEnvironment;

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
});

// Each call is a new client with an empty cache, like another phone.
const phone = (uid: string) => ({ db: env.authenticatedContext(uid).firestore() as unknown as Firestore, uid });
const settingsRef = (uid: string, owner: string, id = 'personal') =>
  doc(env.authenticatedContext(uid).firestore(), 'users', owner, 'settings', id);

// Resolves with the first settings the listener reports; a new client has only the server's.
function readOn(who: ReturnType<typeof phone>) {
  return new Promise<PersonalSettings>((resolve, reject) => {
    const stop = listenPersonalSettings(
      who,
      (settings) => {
        resolve(settings);
        setTimeout(() => stop());
      },
      reject,
    );
  });
}

describe('data layer', () => {
  it('reports the defaults while nothing was chosen', async () => {
    await expect(readOn(phone(ME))).resolves.toEqual(DEFAULT_PERSONAL_SETTINGS);
  });

  it('brings every setting back on another phone', async () => {
    const first = phone(ME);
    await setBackground(first, '#fff7ec');
    await setMemberColor(first, ME, '#2F6FB5');
    await setMemberColor(first, OTHER, '#F2C230');
    await setShowTypeNames(first, true);

    await expect(readOn(phone(ME))).resolves.toEqual({
      theme: { background: '#FFF7EC', members: { [ME]: '#2F6FB5', [OTHER]: '#F2C230' } },
      showTypeNames: true,
    });
  });

  it('keeps what two phones changed in different settings', async () => {
    await Promise.all([
      setMemberColor(phone(ME), ME, '#111111'),
      setMemberColor(phone(ME), OTHER, '#222222'),
      setShowTypeNames(phone(ME), true),
    ]);
    await expect(readOn(phone(ME))).resolves.toEqual({
      theme: { background: null, members: { [ME]: '#111111', [OTHER]: '#222222' } },
      showTypeNames: true,
    });
  });

  it('clears the theme colors and puts them back, leaving the other settings alone', async () => {
    const me = phone(ME);
    await setBackground(me, '#FFF7EC');
    await setMemberColor(me, OTHER, '#F2C230');
    await setShowTypeNames(me, true);
    const { theme } = await readOn(phone(ME));

    await replaceThemeColors(me, { background: null, members: {} });
    await expect(readOn(phone(ME))).resolves.toEqual({ ...DEFAULT_PERSONAL_SETTINGS, showTypeNames: true });

    await replaceThemeColors(me, theme);
    await expect(readOn(phone(ME))).resolves.toEqual({ theme, showTypeNames: true });
  });

  it('refuses something that is not a #RRGGBB color without writing', async () => {
    await expect(setBackground(phone(ME), 'green')).rejects.toThrow();
    await expect(setMemberColor(phone(ME), ME, 'green')).rejects.toThrow();
    await expect(readOn(phone(ME))).resolves.toEqual(DEFAULT_PERSONAL_SETTINGS);
  });
});

describe('Security Rules', () => {
  it('lets the user read and write their own', async () => {
    await assertSucceeds(setShowTypeNames(phone(ME), true));
    await assertSucceeds(setShowTypeNames(phone(ME), false));
    await assertSucceeds(getDoc(settingsRef(ME, ME)));
  });

  it('keeps everyone else out, members of the same calendar too', async () => {
    await env.withSecurityRulesDisabled(async (admin) => {
      const member = (role: string) => ({ role, name: role, joinedAt: new Date(1000) });
      await setDoc(doc(admin.firestore(), 'calendars', ME), {
        ownerUid: ME,
        memberUids: [ME, OTHER],
        members: { [ME]: member('owner'), [OTHER]: member('editor') },
      });
    });
    await setShowTypeNames(phone(ME), true);
    await assertFails(getDoc(settingsRef(OTHER, ME)));
    await assertFails(setDoc(settingsRef(OTHER, ME), { showTypeNames: false }, { merge: true }));
    await assertFails(getDocs(collection(env.authenticatedContext(OTHER).firestore(), 'users', ME, 'settings')));
  });

  it('keeps signed-out users out', async () => {
    const ref = doc(env.unauthenticatedContext().firestore(), 'users', ME, 'settings', 'personal');
    await assertFails(getDoc(ref));
    await assertFails(setDoc(ref, { showTypeNames: true }));
  });

  it('allows only the personal document, and no delete', async () => {
    await assertFails(setDoc(settingsRef(ME, ME, 'other'), { showTypeNames: true }));
    await setShowTypeNames(phone(ME), true);
    await assertFails(deleteDoc(settingsRef(ME, ME)));
  });
});
