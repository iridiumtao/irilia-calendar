// S1: two phones edit offline, then reconnect one after the other (docs/roadmap.md Phase 0).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { adminGet, adminSet } from '../admin.mjs';
import * as M from '../model.mjs';
import { device, uniq } from './helpers.mjs';

const A = 'uidA';
const B = 'uidB';
const DATE = '2027-01-12';
const open = [];

after(async () => { await Promise.all(open.map((d) => d.close())); });

// A calendar shared by A and B (both editors) with one meal of A's, loaded on both phones.
async function scene(mealOver = {}) {
  const cid = uniq('s1');
  await adminSet(M.paths.calendar(cid), M.calendar([{ uid: A, role: M.Role.Owner }, { uid: B, role: M.Role.Editor }]));
  const path = M.paths.meal(cid, DATE, A);
  await adminSet(path, M.meal(A, { date: DATE, name: 'Soup', ...mealOver }));
  const a = device(A);
  const b = device(B);
  open.push(a, b);
  await a.load(path);
  await b.load(path);
  await a.offline();
  await b.offline();
  return { cid, path, a, b };
}

async function syncAll(...phones) {
  const results = [];
  for (const phone of phones) results.push(...(await phone.sync()));
  assert.ok(results.every((r) => r.status === 'ok'), 'every write accepted: ' + JSON.stringify(results));
}

test('S1.1 different fields of one meal: both edits kept', async () => {
  const { path, a, b } = await scene();
  a.update(path, M.edit(A, { name: 'Miso soup' }));
  b.update(path, M.edit(B, { type: M.MealType.EatOut }));
  await syncAll(a, b);
  const doc = await adminGet(path);
  assert.equal(doc.name, 'Miso soup');
  assert.equal(doc.type, M.MealType.EatOut);
});

test('S1.2 same field: the write that arrives last wins and is stamped', async () => {
  const { path, a, b } = await scene();
  a.update(path, M.edit(A, { name: 'A name' }));
  b.update(path, M.edit(B, { name: 'B name' }));
  await syncAll(a, b);
  const doc = await adminGet(path);
  assert.equal(doc.name, 'B name');
  assert.equal(doc.updatedBy, B);
});

test('S1.3 both add items to the same list: both items kept', async () => {
  const { path, a, b } = await scene();
  a.update(path, M.addItem(A, 'itemA', 'Buy tofu'));
  b.update(path, M.addItem(B, 'itemB', 'Slice scallions'));
  await syncAll(a, b);
  const doc = await adminGet(path);
  assert.deepEqual(M.visibleItems(doc.items), ['itemA', 'itemB']);
});

for (const [label, order] of [['remove arrives first', 'ab'], ['check arrives first', 'ba']]) {
  test(`S1.4 one removes an item, the other checks it (${label}): item not shown`, async () => {
    const { path, a, b } = await scene({ items: { x: M.item('Boil noodles') } });
    a.update(path, M.removeItem(A, 'x'));
    b.update(path, M.checkItem(B, 'x'));
    await syncAll(...(order === 'ab' ? [a, b] : [b, a]));
    const doc = await adminGet(path);
    assert.deepEqual(M.visibleItems(doc.items), []);
    assert.equal(doc.items?.x?.text, undefined);
  });
}

test('S1.5 both create the same person\'s meal for the same day: one document, last write whole', async () => {
  const cid = uniq('s1');
  await adminSet(M.paths.calendar(cid), M.calendar([{ uid: A, role: M.Role.Owner }, { uid: B, role: M.Role.Editor }]));
  const path = M.paths.meal(cid, DATE, A);
  const a = device(A);
  const b = device(B);
  open.push(a, b);
  await a.offline();
  await b.offline();
  a.set(path, M.meal(A, { date: DATE, name: 'From A', items: { a1: M.item('A item') } }));
  b.set(path, M.meal(B, { date: DATE, ownerUid: A, name: 'From B', type: M.MealType.Leftovers, items: { b1: M.item('B item') } }));
  await syncAll(a, b);
  const doc = await adminGet(path);
  assert.equal(doc.name, 'From B');
  assert.equal(doc.type, M.MealType.Leftovers);
  assert.deepEqual(M.visibleItems(doc.items), ['b1']);
});

for (const [label, order] of [['delete arrives first', 'ab'], ['edit arrives first', 'ba']]) {
  test(`S1.6 one deletes, the other edits (${label}): stays deleted`, async () => {
    const { path, a, b } = await scene();
    a.update(path, M.softDelete(A));
    b.update(path, M.edit(B, { name: 'Edited while deleted' }));
    await syncAll(...(order === 'ab' ? [a, b] : [b, a]));
    const doc = await adminGet(path);
    assert.notEqual(doc.deletedAt, null);
    assert.equal(doc.deletedBy, A);
    assert.equal(doc.name, 'Edited while deleted');
  });
}
