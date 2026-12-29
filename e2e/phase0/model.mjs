// Single source of the data shapes used by Phase 0 tests (ADR-0004).
// The schema is expected to keep changing in small ways: change shapes here only.
//
// Values are plain JSON with markers, so the same data can go to the JS SDK (Node tests),
// the harness app (native scenarios) and the emulator REST API (seeding):
//   { $server: true }  -> serverTimestamp()
//   { $delete: true }  -> deleteField()
//   { $ts: ISO }       -> Timestamp

export const Role = { Owner: 'owner', Editor: 'editor', Viewer: 'viewer' };
export const MealType = { Cook: 'self cook', EatOut: 'eat out', Leftovers: 'leftovers', NotSure: 'not sure' };
export const MealColor = { Color1: 'color1', Color2: 'color2', Color3: 'color3', Color4: 'color4', Color5: 'color5' };

export const server = { $server: true };
export const remove = { $delete: true };
export const ts = (date = new Date()) => ({ $ts: new Date(date).toISOString() });

export const paths = {
  calendar: (cid) => `calendars/${cid}`,
  meals: (cid) => `calendars/${cid}/meals`,
  meal: (cid, date, ownerUid) => `calendars/${cid}/meals/${date}_${ownerUid}`,
  trips: (cid) => `calendars/${cid}/trips`,
  trip: (cid, id) => `calendars/${cid}/trips/${id}`,
};

// members: [{ uid, role, name }]
export const calendar = (members) => ({
  ownerUid: members.find((m) => m.role === Role.Owner)?.uid ?? members[0].uid,
  memberUids: members.map((m) => m.uid),
  members: Object.fromEntries(members.map((m) => [m.uid, { role: m.role, name: m.name ?? m.uid, joinedAt: ts() }])),
});

export const stamp = (uid) => ({ updatedBy: uid, updatedAt: server });

export const item = (text, done = false) => ({ text, done, addedAt: ts() });

export const meal = (uid, { date, ownerUid = uid, type = MealType.Cook, name = '', items = {}, color = MealColor.Color1 } = {}) => ({
  date,
  ownerUid,
  type,
  backgroundColor: color,
  name,
  items,
  deletedAt: null,
  deletedBy: null,
  ...stamp(uid),
});

export const trip = (uid, { ownerUid = uid, name = '', date = null, items = {} } = {}) => ({
  ownerUid,
  name,
  date,
  items,
  deletedAt: null,
  deletedBy: null,
  ...stamp(uid),
});

// Partial updates (sent with update()).
export const edit = (uid, fields) => ({ ...fields, ...stamp(uid) });
export const addItem = (uid, id, text) => edit(uid, { [`items.${id}`]: item(text) });
export const checkItem = (uid, id, done = true) => edit(uid, { [`items.${id}.done`]: done });
export const removeItem = (uid, id) => edit(uid, { [`items.${id}`]: remove });
export const softDelete = (uid) => edit(uid, { deletedAt: server, deletedBy: uid });

// What the app shows from a stored items map: items without text are not shown (ADR-0003).
export const visibleItems = (items = {}) =>
  Object.entries(items).filter(([, v]) => typeof v?.text === 'string').map(([id]) => id).sort();
