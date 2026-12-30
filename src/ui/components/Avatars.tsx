import { Alert, StyleSheet, Text, View } from 'react-native';

import { t } from '../i18n';
import type { People } from '../people';
import { colors, fonts } from '../theme';
import { Tap } from './Tap';

// Sharing settings come with Phase 2. The design has no sign-out yet, so until Settings exists
// the avatars open a menu with it.
export function Avatars({ people: { me, partner }, onSignOut }: { people: People; onSignOut: () => void }) {
  const list = partner ? [me, partner] : [me];
  const label = t('sharingWith', { names: list.map((p) => p.name).join(', ') });
  const openMenu = () =>
    Alert.alert(label, undefined, [
      { text: t('signOut'), style: 'destructive', onPress: onSignOut },
      { text: t('cancel'), style: 'cancel' },
    ]);
  return (
    <Tap style={styles.avatars} accessibilityRole="button" accessibilityLabel={label} onPress={openMenu}>
      {list.map((p, i) => (
        <View key={p.uid} style={[styles.avatar, { backgroundColor: p.dot }, i > 0 && styles.avatarStacked]}>
          <Text style={[styles.avatarText, { color: p.dotInk }]}>{p.initial}</Text>
        </View>
      ))}
    </Tap>
  );
}

const styles = StyleSheet.create({
  avatars: {
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 44,
    height: 44,
    justifyContent: 'flex-end',
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarStacked: {
    marginLeft: -5,
    borderWidth: 2,
    borderColor: colors.page,
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  avatarText: { fontFamily: fonts.bodyBold, fontSize: 13 },
});
