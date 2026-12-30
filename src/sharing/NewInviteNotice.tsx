import { Text, View } from 'react-native';

import type { InviteEntry } from '../model/mealPlan';
import { InviteCard } from './InviteCard';
import { placeholderStyles as s } from './placeholderStyles';

export type NewInviteNoticeProps = {
  // Pending invites to the signed-in user's email (useMyPendingInvites in connected.ts).
  invites: InviteEntry[];
  accept: (invite: InviteEntry) => Promise<void>;
};

/**
 * TEMPORARY PLACEHOLDER UI. Not the product design. The UI teammate replaces this whole file
 * (see src/sharing/README.md).
 *
 * For people who already have a calendar and then get invited. Renders nothing without invites.
 * Accepting switches the app to the joined calendar (the one joined last opens, ADR-0004); the
 * real UI should say that before they accept, and decide where this prompt lives.
 */
export function NewInviteNotice({ invites, accept }: NewInviteNoticeProps) {
  if (invites.length === 0) return null;
  return (
    <View style={{ alignSelf: 'stretch', gap: 10 }}>
      <Text style={s.line}>你有新的邀請。接受後會改打開對方的行事曆。</Text>
      {invites.map((invite) => (
        <InviteCard key={invite.id} invite={invite} accept={accept} />
      ))}
    </View>
  );
}
