// Test data for the placeholder screens' tests.
import { InviteStatus, Role, type InviteEntry } from '../model/mealPlan';

export const sampleInvite = (overrides: Partial<InviteEntry> = {}): InviteEntry =>
  ({
    id: 'cal1_me@x.co',
    calendarId: 'cal1',
    email: 'me@x.co',
    role: Role.Editor,
    invitedBy: 'owner1',
    invitedByEmail: 'owner@x.co',
    status: InviteStatus.Pending,
    createdAt: null,
    ...overrides,
  }) as unknown as InviteEntry;
