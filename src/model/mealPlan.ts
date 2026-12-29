import type { Timestamp } from '@react-native-firebase/firestore';

// Stored shapes of meals and shopping trips (ADR-0004). Enum values are what Firestore stores;
// add a value to firestore.rules before shipping an app that writes it.

export enum Role {
  Owner = 'owner',
  Editor = 'editor',
  Viewer = 'viewer',
}

export type Member = {
  role: Role;
  name: string; // shown to other members
  joinedAt: Timestamp;
};

export type Calendar = {
  ownerUid: string;
  memberUids: string[]; // for "calendars I belong to" and Security Rules
  members: Record<string, Member>;
};

export enum MealType {
  Cook = 'self cook',
  EatOut = 'eat out',
  Leftovers = 'leftovers',
  NotSure = 'not sure',
}

// Stored as a token; the UI maps each token to an actual color.
export enum MealColor {
  Color1 = 'color1',
  Color2 = 'color2',
  Color3 = 'color3',
  Color4 = 'color4',
  Color5 = 'color5',
}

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

// invites/{calendarId}_{email} (ADR-0004). The id is fixed so Security Rules can read it directly.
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
export type InviteEntry = Invite & { id: string };
