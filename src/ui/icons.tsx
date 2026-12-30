import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { MealIcon, MealType } from '../model/mealPlan';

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

// The icon each meal type shows: the calendar's choice from settings (theme.ts applyLook).
export const typeIcon: Record<MealType, MealIcon> = {
  [MealType.Cook]: MealIcon.ChefHat,
  [MealType.EatOut]: MealIcon.Fork,
  [MealType.Leftovers]: MealIcon.Container,
  [MealType.NotSure]: MealIcon.Nose,
};

const DRAWN_FOR: Partial<Record<MealIcon, MealType>> = {
  [MealIcon.ChefHat]: MealType.Cook,
  [MealIcon.Fork]: MealType.EatOut,
  [MealIcon.Container]: MealType.Leftovers,
  [MealIcon.Nose]: MealType.NotSure,
};

export function MealTypeIcon({ type, ...props }: IconProps & { type: MealType }) {
  return <MealIconShape icon={typeIcon[type]} {...props} />;
}

// Any icon a meal type can have. Drawings from the design's settings page.
export function MealIconShape({ icon, ...props }: IconProps & { icon: MealIcon }) {
  const drawn = DRAWN_FOR[icon];
  if (drawn) return <DefaultTypeIcon type={drawn} {...props} />;
  switch (icon) {
    case MealIcon.Pot:
      return (
        <Frame {...props}>
          {/* A wide pot with a flat lid, a grip and loop handles: the dome-lidded one looked like a bug when small. */}
          <Path d="M3.5 9.5h17" />
          <Path d="M10 9.5V8a2 2 0 0 1 4 0v1.5" />
          <Path d="M5 9.5V17a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3V9.5" />
          <Path d="M5 12H3.8a1 1 0 0 0 0 2H5M19 12h1.2a1 1 0 0 1 0 2H19" />
        </Frame>
      );
    case MealIcon.Pan:
      return (
        <Frame {...props}>
          <Path d="M2.5 12a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0zM15.5 12H22" />
          <Path d="M7 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0z" fill={props.color} stroke="none" />
        </Frame>
      );
    case MealIcon.Bowl:
      return (
        <Frame {...props}>
          <Path d="M3 11.5h18c0 3.5-2 6.5-5.5 8h-7C5 18 3 15 3 11.5zM9 8c-1.2-1.3 1.2-2.2 0-4M14.5 8c-1.2-1.3 1.2-2.2 0-4" />
        </Frame>
      );
    case MealIcon.Pizza:
      return (
        <Frame {...props}>
          <Path d="M12 21L3.8 6.5c5-3 11.4-3 16.4 0zM5.5 9.5c4-2.2 9-2.2 13 0" />
          <Path
            d="M9 12.7a1 1 0 1 0 2 0a1 1 0 1 0 -2 0zM12.8 13a1 1 0 1 0 2 0a1 1 0 1 0 -2 0zM11 16.3a1 1 0 1 0 2 0a1 1 0 1 0 -2 0z"
            fill={props.color}
            stroke="none"
          />
        </Frame>
      );
    case MealIcon.Burger:
      return (
        <Frame {...props}>
          <Path d="M4 10.5a8 6 0 0 1 16 0zM3.5 14c1.6-1.4 2.7 1.2 4.25 0s2.7 1.2 4.25 0 2.7 1.2 4.25 0 2.65 1.4 4.25 0M4.5 17h15a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3z" />
        </Frame>
      );
    case MealIcon.Drink:
      return (
        <Frame {...props}>
          <Path d="M6.2 8.5l1.2 12h9.2l1.2-12M4.5 8.5h15M12 8.5l1.3-5.5H16.5" />
        </Frame>
      );
    case MealIcon.Fridge:
      return (
        <Frame {...props}>
          <Path d="M8.5 3h7A2.5 2.5 0 0 1 18 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 18.5v-13A2.5 2.5 0 0 1 8.5 3zM6 10h12M9.3 6v1.3M9.3 13v3" />
        </Frame>
      );
    case MealIcon.Takeout:
      return (
        <Frame {...props}>
          <Path d="M4 9.5h16L18 20.5H6zM4 9.5L6.5 6h11L20 9.5M8.5 6a3.5 3 0 0 1 7 0" />
        </Frame>
      );
    case MealIcon.Apple:
      return (
        <Frame {...props}>
          <Path d="M12 8c-1.5-1.2-3-1.5-4.3-1C4.5 8 4 12 5.2 15.5c1.1 3.3 3.1 5.5 5 5.1.7-.2 1.2-.4 1.8-.4s1.1.2 1.8.4c1.9.4 3.9-1.8 5-5.1C20 12 19.5 8 16.3 7c-1.3-.5-2.8-.2-4.3 1zM12 8c0-2.2.8-3.8 2.5-4.7" />
        </Frame>
      );
    case MealIcon.Paw:
      return (
        <Frame {...props}>
          <Path
            d="M12 12.2c-2.6 0-5 2.5-5 4.9 0 1.8 1.3 2.8 2.8 2.6 1-.1 1.5-.4 2.2-.4s1.2.3 2.2.4c1.5.2 2.8-.8 2.8-2.6 0-2.4-2.4-4.9-5-4.9zM3.7 11.3a1.3 1.8 0 1 0 2.6 0a1.3 1.8 0 1 0 -2.6 0zM7.9 6.8a1.3 1.9 0 1 0 2.6 0a1.3 1.9 0 1 0 -2.6 0zM13.5 6.8a1.3 1.9 0 1 0 2.6 0a1.3 1.9 0 1 0 -2.6 0zM17.7 11.3a1.3 1.8 0 1 0 2.6 0a1.3 1.8 0 1 0 -2.6 0z"
            fill={props.color}
            stroke="none"
          />
        </Frame>
      );
    default:
      return null;
  }
}

function DefaultTypeIcon({ type, ...props }: IconProps & { type: MealType }) {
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

// The design's settings mark: two sliders.
export function SlidersIcon(props: IconProps) {
  return (
    <Frame strokeWidth={2.2} {...props}>
      <Path d="M4 7h9M18.5 7H20M4 17h1.5M11 17h9" />
      <Circle cx={15.7} cy={7} r={2.7} />
      <Circle cx={8.3} cy={17} r={2.7} />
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
