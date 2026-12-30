import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InviteStatus, Role, type InviteEntry } from '../model/mealPlan';
import { placeholderStyles as s, roleLabel, sharingErrorMessage } from './placeholderStyles';

type InviteRole = Role.Editor | Role.Viewer;

export type ShareCalendarScreenProps = {
  // This calendar's invites in every status (useCalendarInvites in connected.ts); null while loading.
  invites: InviteEntry[] | null;
  // Rejects with EmailNotVerifiedError when the owner's own email is not verified yet.
  invite: (email: string, role: InviteRole) => Promise<void>;
  cancel: (email: string) => Promise<void>;
  onClose: () => void;
};

const STATUS_LABEL: Record<InviteStatus, string> = {
  [InviteStatus.Pending]: '等對方接受',
  [InviteStatus.Accepted]: '已加入',
  [InviteStatus.Cancelled]: '已取消',
};

/**
 * TEMPORARY PLACEHOLDER UI. Not the product design. The UI teammate replaces this whole file
 * (see src/sharing/README.md).
 *
 * The owner invites someone by email as an editor or a viewer, sees the calendar's invites and
 * cancels a pending one. Inviting the same email again replaces the old invite. The real UI must
 * still handle: the owner's own email not verified (EmailNotVerifiedError), sending while offline
 * (the write waits for the server, so it fails or hangs), non-owners (Security Rules reject them),
 * and telling the owner that the other person signs up or signs in with this exact email.
 */
export function ShareCalendarScreen({ invites, invite, cancel, onClose }: ShareCalendarScreenProps) {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InviteRole>(Role.Editor);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (busy) return;
    const trimmed = email.trim();
    if (trimmed === '') return setError('請輸入 Email。');
    if (!trimmed.includes('@')) return setError('Email 格式不正確。');
    setError(null);
    setBusy(true);
    try {
      await invite(trimmed, role);
      setEmail('');
    } catch (e) {
      setError(sharingErrorMessage(e, '邀請沒有寄出。請確認網路連線再試一次。'));
    } finally {
      setBusy(false);
    }
  };

  const onCancel = (target: string) => {
    cancel(target).catch(() => setError('沒有取消成功。請確認網路連線再試一次。'));
  };

  return (
    <ScrollView
      style={s.screen}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 16, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }}
    >
      <Text accessibilityRole="header" style={s.title}>
        共用行事曆
      </Text>
      <Text style={s.line}>對方要用這個 Email 註冊或登入，才收得到邀請。</Text>

      <TextInput
        accessibilityLabel="對方的 Email"
        placeholder="對方的 Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        onSubmitEditing={send}
        style={[s.card, { fontSize: 16, color: '#111' }]}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([Role.Editor, Role.Viewer] as const).map((r) => (
          <Pressable
            key={r}
            accessibilityRole="button"
            accessibilityState={{ selected: role === r }}
            onPress={() => setRole(r)}
            style={[s.card, { flex: 1, alignItems: 'center' }, role === r && { borderColor: '#111' }]}
          >
            <Text style={[s.line, role === r && { color: '#111', fontWeight: '600' }]}>{roleLabel(r)}</Text>
          </Pressable>
        ))}
      </View>

      {error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="寄出邀請"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={send}
        style={({ pressed }) => [s.primary, (pressed || busy) && s.dimmed]}
      >
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>寄出邀請</Text>}
      </Pressable>

      {invites === null ? (
        <ActivityIndicator />
      ) : (
        invites.map((item) => (
          <View key={item.id} style={[s.card, { flexDirection: 'row', alignItems: 'center' }]}>
            <Text style={[s.line, { flex: 1 }]}>
              {item.email}・{roleLabel(item.role)}・{STATUS_LABEL[item.status]}
            </Text>
            {item.status === InviteStatus.Pending && (
              <Pressable accessibilityRole="button" accessibilityLabel="取消邀請" onPress={() => onCancel(item.email)}>
                <Text style={s.link}>取消</Text>
              </Pressable>
            )}
          </View>
        ))
      )}

      <Pressable accessibilityRole="button" onPress={onClose}>
        <Text style={s.link}>返回</Text>
      </Pressable>
    </ScrollView>
  );
}
