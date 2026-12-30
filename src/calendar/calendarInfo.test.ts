import { Role, MemberPicture } from '../model/mealPlan';
import { readCalendar } from './calendarInfo';
import { DEFAULT_MEMBER_NAME } from './myCalendar';

const at = (ms: number) => ({ toMillis: () => ms });

const calendar = {
  ownerUid: 'o',
  memberUids: ['o', 'e', 'v'],
  members: {
    v: { role: 'viewer', name: 'Vic', joinedAt: at(3) },
    o: { role: 'owner', name: 'Olly', joinedAt: at(1) },
    e: { role: 'editor', name: 'Eve', joinedAt: at(2) },
  },
};

describe('readCalendar', () => {
  test('lists members in the order they joined, with my role', () => {
    expect(readCalendar(calendar, 'e')).toEqual({
      ownerUid: 'o',
      myRole: Role.Editor,
      members: [
        { uid: 'o', role: Role.Owner, name: 'Olly', joinedAt: 1, picture: MemberPicture.Letter },
        { uid: 'e', role: Role.Editor, name: 'Eve', joinedAt: 2, picture: MemberPicture.Letter },
        { uid: 'v', role: Role.Viewer, name: 'Vic', joinedAt: 3, picture: MemberPicture.Letter },
      ],
    });
  });

  test('my role is null when I am not a member', () => {
    expect(readCalendar(calendar, 'gone').myRole).toBeNull();
  });

  // ADR-0004: the owner can write odd member entries, so reading has to cope with them, and agree
  // with Security Rules, which go by memberUids and ownerUid.
  test('copes with malformed member entries', () => {
    const info = readCalendar(
      {
        ownerUid: 'o',
        memberUids: ['o', 'x', 'y', 'z', 'w', 'p'],
        members: {
          o: { role: 'viewer', name: 'Olly', joinedAt: at(1) }, // ownerUid is always the owner
          x: { role: 'admin', name: 'Xan', joinedAt: at(2), picture: 'cat' }, // unknown role: can only look; unknown picture: the letter
          p: { role: 'owner', name: 'Pat', joinedAt: at(3), picture: 'komodo' }, // not ownerUid: an editor
          y: 'not a map', // still a member: a viewer with the default name
          z: { role: 'editor' }, // no name or time
          // w is in memberUids but has no entry: a viewer with the default name
          q: { role: 'editor', name: 'Quin', joinedAt: at(4) }, // not in memberUids: left out
        },
      },
      'x',
    );
    expect(info.myRole).toBe(Role.Viewer);
    expect(info.members).toEqual([
      { uid: 'o', role: Role.Owner, name: 'Olly', joinedAt: 1, picture: MemberPicture.Letter },
      { uid: 'x', role: Role.Viewer, name: 'Xan', joinedAt: 2, picture: MemberPicture.Letter },
      { uid: 'p', role: Role.Editor, name: 'Pat', joinedAt: 3, picture: MemberPicture.Komodo },
      { uid: 'y', role: Role.Viewer, name: DEFAULT_MEMBER_NAME, joinedAt: null, picture: MemberPicture.Letter },
      { uid: 'z', role: Role.Editor, name: DEFAULT_MEMBER_NAME, joinedAt: null, picture: MemberPicture.Letter },
      { uid: 'w', role: Role.Viewer, name: DEFAULT_MEMBER_NAME, joinedAt: null, picture: MemberPicture.Letter },
    ]);
  });

  test('an empty or missing document reads as no members', () => {
    expect(readCalendar(undefined, 'o')).toEqual({ ownerUid: null, myRole: null, members: [] });
  });
});
