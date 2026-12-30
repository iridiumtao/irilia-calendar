import { StyleSheet, Text, View } from 'react-native';

import { t } from '../i18n';
import type { People } from '../people';
import { colors, fonts } from '../theme';
import { Tap } from './Tap';

// The people sharing the calendar; opens "Who's at the table".
export function Avatars({ people: { me, partner }, onPress }: { people: People; onPress: () => void }) {
  const list = partner ? [me, partner] : [me];
  const label = t('sharingWith', { names: list.map((p) => p.name).join(', ') });
  return (
    <Tap style={styles.avatars} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      {list.map((p, i) => (
        <View
          key={p.uid}
          style={[
            styles.avatar,
            { backgroundColor: p.dot },
            i > 0 && [styles.avatarStacked, { borderColor: colors.page }],
          ]}
        >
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
