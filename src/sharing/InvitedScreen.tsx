import { Pressable, ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { InviteEntry } from '../model/mealPlan';
import { InviteCard } from './InviteCard';
import { placeholderStyles as s } from './placeholderStyles';

export type InvitedScreenProps = {
  // From useMyCalendar's `invited` state.
  invites: InviteEntry[];
  accept: (invite: InviteEntry) => Promise<void>;
  startOwnCalendar: () => void;
  onSignOut: () => void;
  signingOut: boolean;
};

/**
 * TEMPORARY PLACEHOLDER UI. Not the product design. The UI teammate replaces this whole file
 * (see src/sharing/README.md).
 *
 * Shown on first sign-in when useMyCalendar returns `invited`: someone already invited this email,
 * so the user chooses between joining (accept) and their own calendar (startOwnCalendar). Never
 * accept for them (ADR-0004). The real UI must still offer sign-out here, since a wrong account
 * can land on this screen, and should explain what each choice means.
 */
export function InvitedScreen({ invites, accept, startOwnCalendar, onSignOut, signingOut }: InvitedScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={{ gap: 16, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }}
    >
      <Text accessibilityRole="header" style={s.title}>
        有人邀請你一起用行事曆
      </Text>
      <Text style={s.line}>接受後會和對方共用同一個行事曆。也可以先建立自己的行事曆。</Text>
      {invites.map((invite) => (
        <InviteCard key={invite.id} invite={invite} accept={accept} />
      ))}
      <Pressable accessibilityRole="button" onPress={startOwnCalendar}>
        <Text style={s.link}>建立我自己的行事曆</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onSignOut} disabled={signingOut}>
        <Text style={[s.link, signingOut && s.dimmed]}>登出</Text>
      </Pressable>
    </ScrollView>
  );
}
