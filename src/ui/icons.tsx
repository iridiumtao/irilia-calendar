import Svg, { G, Path, Rect } from 'react-native-svg';

import { MealType } from '../model/mealPlan';

// Line icons from the design canvas, drawn on a 24×24 grid. Decorative: the text next to them
// says what they mean, so screen readers skip them.

type IconProps = { size: number; color: string; strokeWidth?: number };

function Frame({ size, color, strokeWidth = 1.9, children }: IconProps & { children: React.ReactNode }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </Svg>
  );
}

export function MealTypeIcon({ type, ...props }: IconProps & { type: MealType }) {
  switch (type) {
    case MealType.Cook:
      return (
        <Frame {...props}>
          {/* A chef's hat: the pot it replaced looked like a bug at calendar size. */}
          <Path d="M6.5 14.5a3.5 3.5 0 0 1 .3-6.9 5.2 5.2 0 0 1 10.4 0 3.5 3.5 0 0 1 .3 6.9" />
          <Path d="M6.5 14.5V19a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-4.5" />
          <Path d="M6.5 17.5h11" />
        </Frame>
      );
    case MealType.EatOut:
      return (
        <Frame {...props}>
          <Path d="M7.5 3v18" />
          <Path d="M4 3v5a3.5 3.5 0 0 0 7 0V3" />
          <Path d="M17.5 21V3c-2.6 1.6-4 4.8-4 8.5V14h4" />
        </Frame>
      );
    case MealType.Leftovers:
      return (
        <Frame {...props}>
          <Rect x="2" y="6" width="20" height="4" rx="1.5" />
          <Path d="M3.8 10l1 6.3a2.2 2.2 0 0 0 2.2 1.9h10a2.2 2.2 0 0 0 2.2-1.9l1-6.3" />
          <Path d="M4.4 14c2.5-1.6 5 1.6 7.6 0s5.1-1.6 7.6 0" />
        </Frame>
      );
    case MealType.NotSure:
      return (
        <Frame {...props}>
          <G transform="translate(-2.1 -2.1) scale(1.18)">
            <Path
              d="M9.3 6h5.4c1.3 0 1.9 1.5 1 2.4l-2.7 2.8a1.4 1.4 0 0 1-2 0L8.3 8.4c-.9-.9-.3-2.4 1-2.4z"
              fill={props.color}
            />
            <Path d="M12 11.5v3" />
            <Path d="M12 14.5c0 2.3-1.7 3.8-4 3.8s-4-1.5-4-3.6" />
            <Path d="M12 14.5c0 2.3 1.7 3.8 4 3.8s4-1.5 4-3.6" />
          </G>
        </Frame>
      );
  }
}

export function BagIcon(props: IconProps) {
  return (
    <Frame strokeWidth={2.2} {...props}>
      <Path d="M5 8.5h14l-1 12H6z" />
      <Path d="M8.5 11V7a3.5 3.5 0 0 1 7 0v4" />
    </Frame>
  );
}

export function ChevronIcon({ direction, ...props }: IconProps & { direction: 'left' | 'right' }) {
  return (
    <Frame strokeWidth={2.5} {...props}>
      <Path d={direction === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
    </Frame>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Frame strokeWidth={2.5} {...props}>
      <Path d="M12 5v14M5 12h14" />
    </Frame>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Frame strokeWidth={2.5} {...props}>
      <Path d="M6 6l12 12M18 6L6 18" />
    </Frame>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Frame strokeWidth={2.5} {...props}>
      <Path d="M5 12.5l4.5 4.5L19 7.5" />
    </Frame>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <Frame {...props}>
      <Rect x={3.5} y={5} width={17} height={15.5} rx={3} />
      <Path d="M3.5 10h17M8 2.8V7M16 2.8V7" />
    </Frame>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <Frame strokeWidth={2.2} {...props}>
      <Path d="M4.5 7h15" />
      <Path d="M9.5 7V5.5a1.5 1.5 0 0 1 1.5-1.5h2a1.5 1.5 0 0 1 1.5 1.5V7" />
      <Path d="M6.5 7l.8 11.2A2 2 0 0 0 9.3 20h5.4a2 2 0 0 0 2-1.8L17.5 7" />
      <Path d="M10.5 11v5M13.5 11v5" />
    </Frame>
  );
}
