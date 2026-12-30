import { Image, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { MemberPicture } from '../../model/mealPlan';
import type { Person } from '../people';

export const PICTURE_SOURCES = {
  [MemberPicture.Komodo]: require('../../../assets/pictures/komodo.png'),
  [MemberPicture.PlushKomodo]: require('../../../assets/pictures/plush-komodo.png'),
  [MemberPicture.Iri]: require('../../../assets/pictures/iri.png'),
};

type FaceProps = {
  person: Pick<Person, 'initial' | 'dotInk' | 'picture' | 'faceBg'>;
  style: StyleProp<ViewStyle>; // size, radius and placement: Face fills the circle and clips to it
  textStyle: StyleProp<TextStyle>; // the initial's font
  letterBg?: string; // in place of the person's colour behind the initial
  letterInk?: string;
};

// A member's initial on their colour, or the picture they chose in Settings (ADR-0010). The picture
// has no label of its own: wherever it appears, the person's name is beside it.
export function Face({ person, style, textStyle, letterBg, letterInk }: FaceProps) {
  const picture = person.picture === MemberPicture.Letter ? null : PICTURE_SOURCES[person.picture];
  return (
    <View style={[styles.face, style, { backgroundColor: picture ? person.faceBg : (letterBg ?? person.faceBg) }]}>
      {picture ? (
        <Image source={picture} style={styles.picture} />
      ) : (
        <Text style={[textStyle, { color: letterInk ?? person.dotInk }]}>{person.initial}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  face: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  picture: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
});
