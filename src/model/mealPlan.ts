import type { Timestamp } from '@react-native-firebase/firestore';

// Stored shapes of meals and shopping trips (ADR-0004). Enum values are what Firestore stores;
// add a value to firestore.rules before shipping an app that writes it.

export enum Role {
  Owner = 'owner',
  Editor = 'editor',
  Viewer = 'viewer',
}

// The picture a member shows beside their plans, chosen in Settings (ADR-0012). Every member sees it.
// Letter is the first letter of their name, on their colour; it is also what a missing value means.
export enum MemberPicture {
  Letter = 'letter',
  Komodo = 'komodo',
  PlushKomodo = 'plush komodo',
  Iri = 'iri',
}

export type Member = {
  role: Role;
  name: string; // shown to other members
  joinedAt: Timestamp;
  picture?: MemberPicture; // missing until they choose one: Letter
  // Their own list backgrounds (ADR-0014): a meal's tint uses its owner's colours. A colour
  // missing here falls back to the calendar's shared look.
  listColors?: Partial<Record<ListColor, HexColor>>;
};

export type Calendar = {
  ownerUid: string;
  memberUids: string[]; // for "calendars I belong to" and Security Rules
  members: Record<string, Member>;
  // Set when the owner gave this calendar up to join someone else's (ADR-0007).
  // Nothing is deleted; the app no longer opens it. Missing on calendars made before this existed.
  closedAt?: Timestamp | null;
};

export enum MealType {
  Cook = 'self cook',
  EatOut = 'eat out',
  Leftovers = 'leftovers',
  NotSure = 'not sure',
}

// Stored as a token, so members can change the palette without migrating meals. Color1 is white
// (no tint) and stays white; CalendarLook.listColors maps the other four to actual colors.
export enum MealColor {
  Color1 = 'color1',
  Color2 = 'color2',
  Color3 = 'color3',
  Color4 = 'color4',
  Color5 = 'color5',
}

// The list tints members can recolor in settings: every MealColor but Color1, which is white.
export type ListColor = Exclude<MealColor, MealColor.Color1>;

// The 16 icons in the design. Stored as an id; the app draws it.
export enum MealIcon {
  Pot = 'pot',
  Pan = 'pan',
  ChefHat = 'hat',
  Bowl = 'bowl',
  Fork = 'fork',
  Pizza = 'pizza',
  Burger = 'burger',
  Drink = 'cup',
  Container = 'box',
  Fridge = 'fridge',
  Takeout = 'takeout',
  Apple = 'apple',
  Nose = 'nose',
  Paw = 'paw',
  Question = 'ask',
  Heart = 'heart',
}

export type HexColor = string; // '#RRGGBB'

// calendars/{cid}/settings/look: the look every member sees (ADR-0005). Fields may be
// missing; the app fills them from its built-in defaults (src/data/look.ts).
export type CalendarLook = {
  // name: what the family calls this type instead of its default ("Takeout" for Eat out); absent or
  // empty means the default.
  types: Record<MealType, { icon: MealIcon; color: HexColor; name?: string }>;
  listColors: Record<ListColor, HexColor>;
  updatedBy: string;
  updatedAt: Timestamp;
};

export type Item = {
  text: string; // items without text are not shown (ADR-0003)
  done: boolean;
  addedAt: Timestamp; // client time, only for ordering
};

type Stamped = {
  deletedAt: Timestamp | null;
  deletedBy: string | null;
  updatedBy: string;
  updatedAt: Timestamp;
};

export type Meal = Stamped & {
  date: string; // 'YYYY-MM-DD', local date
  ownerUid: string; // whose meal it is, not necessarily who created it
  type: MealType;
  backgroundColor: MealColor;
  name: string;
  items: Record<string, Item>;
};

export type Trip = Stamped & {
  ownerUid: string;
  name: string;
  date: string | null; // null: no date yet
  items: Record<string, Item>;
};

export enum InviteStatus {
  Pending = 'pending',
  Accepted = 'accepted',
  Cancelled = 'cancelled',
}

// invites/{calendarId}_{email} (ADR-0006). The id is fixed so Security Rules can read it directly.
export type Invite = {
  calendarId: string;
  email: string; // always lowercase
  role: Role.Editor | Role.Viewer;
  invitedBy: string;
  invitedByEmail: string; // the inviter's verified email, so the invitee can see who it is from
  status: InviteStatus;
  acceptedBy?: string; // uid of whoever accepted it
  createdAt: Timestamp;
};

// An invite as the app reads it, with its document id.
// code is set only on one found by its code, and then joining uses the code instead of the email.
export type InviteEntry = Invite & { id: string; code?: string };

// inviteCodes/{code} (ADR-0010): what someone who only knows the code may see of its invite.
// createdAt equals the invite's; once they differ, the invite was sent again and the code is dead.
export type InviteCode = Pick<Invite, 'calendarId' | 'email' | 'role' | 'invitedByEmail' | 'createdAt'>;
