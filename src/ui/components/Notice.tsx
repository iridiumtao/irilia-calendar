import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '../theme';

// The design's tinted box: something to know, with what to do about it below.
export function Notice(props: { title: string; line: string; alert?: boolean; children?: ReactNode }) {
  return (
    <View accessibilityRole={props.alert ? 'alert' : undefined} style={[styles.notice, { backgroundColor: colors.selected }]}>
      <Text style={styles.title}>{props.title}</Text>
      <Text style={styles.line}>{props.line}</Text>
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { alignSelf: 'stretch', padding: 18, borderRadius: 28, gap: 8 },
  title: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 23, color: colors.ink },
  line: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
});
