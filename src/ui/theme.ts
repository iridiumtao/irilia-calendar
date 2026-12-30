import { MealColor, MealType } from '../model/mealPlan';

// Colors and type from the design canvas "Meal plan app design".

export const colors = {
  page: '#E8F3F1', // app background
  card: '#FFFFFF',
  ink: '#22302D', // main text
  inkSoft: '#4B635F', // secondary text, primary buttons
  inkMuted: '#5A6F6B',
  line: '#CFDCD9',
  outline: '#6B827E',
  selected: '#D3E2DF',
  me: '#4B635F',
  partner: '#EACAEE',
  partnerSoft: '#F3E2F6',
  danger: '#C4372A',
  focus: '#2F6FDE',
  onDark: '#FFFFFF',
};

// Fonts are loaded in App.tsx. Each weight is its own family because custom fonts do not pick a
// weight from fontWeight reliably on Android.
export const fonts = {
  display: 'JosefinSans-Regular',
  displayBold: 'JosefinSans-Bold',
  body: 'Figtree-Regular',
  bodyMedium: 'Figtree-Medium',
  bodySemiBold: 'Figtree-SemiBold',
  bodyBold: 'Figtree-Bold',
};

export const fontFiles = {
  [fonts.display]: require('../../assets/fonts/JosefinSans-Regular.ttf'),
  [fonts.displayBold]: require('../../assets/fonts/JosefinSans-Bold.ttf'),
  [fonts.body]: require('../../assets/fonts/Figtree-Regular.ttf'),
  [fonts.bodyMedium]: require('../../assets/fonts/Figtree-Medium.ttf'),
  [fonts.bodySemiBold]: require('../../assets/fonts/Figtree-SemiBold.ttf'),
  [fonts.bodyBold]: require('../../assets/fonts/Figtree-Bold.ttf'),
};

// How each meal type looks: icon stroke on the calendar, and the badge fill and text.
export const mealTypeLook: Record<MealType, { line: string; bg: string; fg: string }> = {
  [MealType.Cook]: { line: '#6B3FA0', bg: '#6B3FA0', fg: '#FFFFFF' },
  [MealType.EatOut]: { line: '#2A7D4E', bg: '#2A7D4E', fg: '#FFFFFF' },
  [MealType.Leftovers]: { line: '#DB4C93', bg: '#F7A8CB', fg: '#22302D' },
  [MealType.NotSure]: { line: '#A35A1F', bg: '#A35A1F', fg: '#FFFFFF' },
};

export const shoppingLook = { line: '#4B635F', bg: '#4B635F', fg: '#FFFFFF' };

// The data stores only a token; the design's Default, Blue, Mint, Peach and Lilac, in that order.
export const mealColorFill: Record<MealColor, string> = {
  [MealColor.Color1]: '#FFFFFF',
  [MealColor.Color2]: '#CBE3F9',
  [MealColor.Color3]: '#BFEBD9',
  [MealColor.Color4]: '#FFD6BC',
  [MealColor.Color5]: '#DFD5F8',
};

// Press feedback, shared by every button (components/Tap.tsx) and the date circles.
export const press = { scale: 0.94, shade: 'rgba(10, 28, 22, 0.14)' };
