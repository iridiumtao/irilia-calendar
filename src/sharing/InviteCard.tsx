import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import type { InviteEntry } from '../model/mealPlan';
import { placeholderStyles as s, roleLabel, sharingErrorMessage } from './placeholderStyles';

export type InviteCardProps = {
  invite: InviteEntry;
  // Rejects with EmailNotVerifiedError when the email is not verified yet.
  accept: (invite: InviteEntry) => Promise<void>;
};

/**
 * TEMPORARY PLACEHOLDER UI. Not the product design. The UI teammate replaces this whole file
 * (see src/sharing/README.md).
 *
 * One pending invite: who it is from (invitedByEmail), the role, and an accept button. Used by
 * InvitedScreen and NewInviteNotice. The real UI must still handle the same three outcomes:
 * accepting (spinner; on success the joined calendar opens by itself, so stay quiet), email not
 * verified (EmailNotVerifiedError: ask them to verify, then try again), and any other failure
 * (offline, or the owner cancelled the invite meanwhile).
 */
export function InviteCard({ invite, accept }: InviteCardProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onAccept = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await accept(invite);
      // The calendar opens once the server confirms; this card goes away with it.
    } catch (e) {
      setError(sharingErrorMessage(e, '沒有接受成功。請確認網路連線；如果還是不行，這個邀請可能已經被取消了。'));
      setBusy(false);
    }
  };

  return (
    <View style={s.card}>
      <Text style={s.line}>
        {invite.invitedByEmail} 邀請你一起用行事曆（{roleLabel(invite.role)}）
      </Text>
      {error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="接受"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={onAccept}
        style={({ pressed }) => [s.primary, (pressed || busy) && s.dimmed]}
      >
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>接受</Text>}
      </Pressable>
    </View>
  );
}
