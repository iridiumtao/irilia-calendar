import {
  arrayRemove,
  collection,
  deleteField,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
} from '@react-native-firebase/firestore';
import { InviteStatus, MemberPicture, Role, type HexColor, type ListColor } from '../model/mealPlan';
import type { CalendarContext } from './context';
import { removedCalendarsFor } from './removedCalendars';
import { isHexColor } from './lookValues';
import { dropCutEmoji } from './text';

// Changing a member's role, stopping sharing and leaving (ADR-0004 權限, ADR-0008). Security Rules
// are in firestore.rules (changingRole, removing) and tested in test/sharing.test.ts. Members'
// meals and trips always stay in the calendar.

const calendarRef = (ctx: CalendarContext) => doc(ctx.db, 'calendars', ctx.calendarId);

// Takes one member out of memberUids and members, in the same write.
const removal = (uid: string) => ({ memberUids: arrayRemove(uid), [`members.${uid}`]: deleteField() });

// The owner's own calendar has their uid as its id (ADR-0006), and the owner never changes their own
// role, is never removed and never leaves. Rejected here too, before anything is written.
const notTheOwner = (ctx: CalendarContext, uid: string) =>
  uid === ctx.calendarId ? Promise.reject(new Error('The calendar owner cannot be changed or removed')) : null;

// The owner makes a member an editor or a viewer. Only the role is written, so the member's name and
// joinedAt stay as they were. The role on their accepted invite is not changed; show roles from the
// calendar's members, not from invites.
export function changeMemberRole(
  owner: CalendarContext,
  memberUid: string,
  role: Role.Editor | Role.Viewer,
): Promise<void> {
  // Security Rules do not check the value yet (ADR-0004 已知缺口), so check it here.
  if (role !== Role.Editor && role !== Role.Viewer) return Promise.reject(new Error(`Not a member role: ${role}`));
  return notTheOwner(owner, memberUid) ?? updateDoc(calendarRef(owner), { [`members.${memberUid}.role`]: role });
}

// Any member, viewers too, chooses the picture everyone sees beside their plans (ADR-0012). Only
// their own entry's picture is written; Security Rules allow nothing else (changingMyPicture).
export function setMyPicture(ctx: CalendarContext, picture: MemberPicture): Promise<void> {
  if (!Object.values(MemberPicture).includes(picture)) return Promise.reject(new Error(`Not a picture: ${picture}`));
  return updateDoc(calendarRef(ctx), { [`members.${ctx.uid}.picture`]: picture });
}

// Any member chooses their own list backgrounds (ADR-0014). Only they see them in Settings; others
// see them on that member's meals. Only their own entry's listColors is written (changingMyListColors).
export function setMyListColor(ctx: CalendarContext, listColor: ListColor, color: HexColor): Promise<void> {
  if (!isHexColor(color)) return Promise.reject(new Error(`Not a #RRGGBB color: ${color}`));
  return updateDoc(calendarRef(ctx), { [`members.${ctx.uid}.listColors.${listColor}`]: color.toUpperCase() });
}

// Replaces all of your list backgrounds: null for 「恢復原本樣子」 (back to the calendar's shared
// ones), the earlier colours for its Undo.
export function replaceMyListColors(
  ctx: CalendarContext,
  colors: Partial<Record<ListColor, HexColor>> | null,
): Promise<void> {
  const value = colors && Object.keys(colors).length ? colors : deleteField();
  return updateDoc(calendarRef(ctx), { [`members.${ctx.uid}.listColors`]: value });
}

// Changes the signed-in user's own name in the calendar, whatever their role. Only the name is written.
export function renameMe(me: CalendarContext, name: string): Promise<void> {
  return updateDoc(calendarRef(me), { [`members.${me.uid}.name`]: dropCutEmoji(name) });
}

// The owner stops sharing with a member: removes them and marks the invite they accepted cancelled,
// in one batch, so the owner's invite list shows them as no longer invited. Inviting them again with
// inviteByEmail works after this. The invite is looked up by who accepted it; offline the lookup
// falls back to this phone's cache, and when nothing is found the member is still removed and the
// invite keeps showing as accepted. Like every write (ADR-0003), the promise settles only when the
// server answers, so offline it waits for reconnection; do not await it in UI code.
// Rejected when the member has already left: the removal would change nothing, which Security Rules
// refuse. The owner's member list then updates and the member is gone anyway.
export async function stopSharing(owner: CalendarContext, memberUid: string): Promise<void> {
  const rejected = notTheOwner(owner, memberUid);
  if (rejected) return rejected;
  const accepted = await getDocs(
    query(
      collection(owner.db, 'invites'),
      where('calendarId', '==', owner.calendarId),
      where('acceptedBy', '==', memberUid),
    ),
  );
  const batch = writeBatch(owner.db);
  batch.update(calendarRef(owner), removal(memberUid));
  accepted.docs.forEach((invite) => batch.update(invite.ref, { status: InviteStatus.Cancelled }));
  return batch.commit();
}

// An editor or a viewer leaves the calendar. Their invite stays accepted and cannot be used again;
// coming back needs a new invite from the owner. Once the server confirms, watchMyCalendar opens
// their own calendar, an invite waiting for them, or creates their own. The leave is noted on this
// phone first, so it is not told as a removal (src/calendar/removedCalendars.ts).
export function leaveCalendar(me: CalendarContext): Promise<void> {
  const rejected = notTheOwner(me, me.uid);
  if (rejected) return rejected;
  const removed = removedCalendarsFor(me.db.app.name, me.uid);
  removed.noteLeaving(me.calendarId);
  return updateDoc(calendarRef(me), removal(me.uid)).catch((error) => {
    // Still a member, e.g. the owner removed them first; a later disappearance is a removal.
    removed.takeLeaving(me.calendarId);
    throw error;
  });
}
