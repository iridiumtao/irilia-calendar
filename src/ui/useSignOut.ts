import { useState } from 'react';
import { Alert } from 'react-native';

import { t } from './i18n';

export type SignOutDeps = {
  checkUnsyncedChanges: () => Promise<boolean>;
  signOut: () => Promise<void>;
};

// Signing out deletes changes not yet sent, so warn first and default to staying signed in
// (Phase 0 S3.3). The local cache is cleared in src/auth once the signed-out state arrives.
export function useSignOut({ checkUnsyncedChanges, signOut }: SignOutDeps) {
  const [busy, setBusy] = useState(false);

  const run = async () => {
    try {
      await signOut();
    } catch {
      Alert.alert(t('signOutFailedTitle'), t('signOutFailedLine'));
      setBusy(false);
    }
  };

  const start = async () => {
    if (busy) return;
    setBusy(true);
    if (!(await checkUnsyncedChanges())) return run();
    Alert.alert(t('unsyncedTitle'), t('unsyncedLine'), [
      { text: t('stayIn'), style: 'cancel', onPress: () => setBusy(false) },
      { text: t('signOutAnyway'), style: 'destructive', onPress: run },
    ]);
  };

  return { signOut: start, busy };
}
