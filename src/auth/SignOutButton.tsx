import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';

export type SignOutButtonProps = {
  checkUnsyncedChanges: () => Promise<boolean>;
  signOut: () => Promise<void>;
};

/**
 * TEMPORARY TEST UI. Not the product design.
 *
 * The UI teammate owns where and how sign-out appears. Whatever replaces this
 * button must keep its behavior: call checkUnsyncedChanges() first and, if it
 * is true, warn that unsent edits will be lost and default to staying signed in
 * (Phase 0 S3.3). The cache itself is cleared in firebaseAuthService.ts.
 */
export function SignOutButton({ checkUnsyncedChanges, signOut }: SignOutButtonProps) {
  const [busy, setBusy] = useState(false);

  const runSignOut = async () => {
    try {
      await signOut();
    } catch {
      Alert.alert('沒有登出', '請再試一次。');
      setBusy(false);
    }
  };

  const onPress = async () => {
    setBusy(true);
    if (!(await checkUnsyncedChanges())) {
      await runSignOut();
      return;
    }
    // Default to staying signed in: signing out now deletes edits not yet uploaded.
    Alert.alert('有修改還沒上傳', '現在登出，這些修改會消失。連上網路等它上傳完再登出比較安全。', [
      { text: '先不要登出', style: 'cancel', onPress: () => setBusy(false) },
      { text: '仍要登出', style: 'destructive', onPress: runSignOut },
    ]);
  };

  return (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={styles.button}>
      <Text style={styles.text}>登出</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { paddingVertical: 12, paddingHorizontal: 20 },
  text: { color: '#c62828', fontSize: 16 },
});
