import { useEffect } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { ConfirmDialog } from '../components/ConfirmDialog';
import { t } from '../i18n';

type GuestSignOutDialogProps = { onCreateAccount: () => void; onStay: () => void; onSignOut: () => void };

// A guest can never sign in to the same calendar again (ADR-0011), so signing out always asks first,
// and offers an account as the way to keep it.
export function GuestSignOutDialog({ onCreateAccount, onStay, onSignOut }: GuestSignOutDialogProps) {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onStay();
      return true;
    });
    return () => sub.remove();
  }, [onStay]);

  return (
    <View style={styles.layer}>
      <ConfirmDialog
        title={t('guestSignOutTitle')}
        line={t('guestSignOutLine')}
        mainLabel={t('signUpButton')}
        onMain={onCreateAccount}
        keepLabel={t('stayIn')}
        onKeep={onStay}
        goLabel={t('signOutAnyway')}
        onGo={onSignOut}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 40, elevation: 40 }, // above settings
});
