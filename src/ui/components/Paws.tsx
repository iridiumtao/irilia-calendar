import { StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { softOf } from '../people';
import { colors } from '../theme';

// The two paws holding your partner's card in the design, reaching in from the screen's right
// edge. Placed with `top`; `width` runs from the card to the screen edge. `color` is the other
// person's colour: the toes use it, the paws a lighter tint of it.
type PawsProps = { top: number; width: number; height?: number; color?: string };

export function Paws({ top, width, height = 72, color = colors.partner }: PawsProps) {
  // The design draws them from a 153-high box; longer arms just extend past the screen edge.
  const box = (width * 153) / height;
  const paw = (
    <>
      <Path
        d={`M${box + 60} 6H44C38 1 26 0 17 3C6 6 2 13 2 20S6 34 17 37C26 40 38 39 44 34H${box + 60}`}
        fill={softOf(color)}
        stroke={colors.ink}
        strokeWidth={3.2}
        strokeLinejoin="round"
      />
      <Path d="M3.5 14.5H13M3.5 25.5H13" stroke={colors.ink} strokeWidth={3} strokeLinecap="round" />
      <Path d="M62 7.5V16M74 7.5V19M86 7.5V16" stroke={color} strokeWidth={5} strokeLinecap="round" />
    </>
  );
  return (
    <View
      pointerEvents="none"
      style={[styles.paws, { top }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={width} height={height} viewBox={`0 0 ${box} 153`} fill="none">
        <G transform="translate(0 7) rotate(12 20 20)">{paw}</G>
        <G transform="translate(0 105) rotate(-12 20 20)">{paw}</G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  paws: { position: 'absolute', zIndex: 3, right: 0 },
});
