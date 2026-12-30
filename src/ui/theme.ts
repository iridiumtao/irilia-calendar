import {
  COLOR1_FILL,
  DEFAULT_BACKGROUND,
  DEFAULT_LOOK,
  DEFAULT_MEMBER_COLORS,
  DEFAULT_MY_COLOR,
} from '../model/appearanceDefaults';
import { MealColor, MealType } from '../model/mealPlan';
import { getLanguage } from './i18n';

// Colors and type from the design canvas "Meal plan app design". Colors people can change in settings
// (background, members, meal types, list tints) come from src/model/appearanceDefaults.ts, so the
// first screen and 「恢復原本樣子」 match; the rest here are fixed interface colors.

export const colors = {
  page: DEFAULT_BACKGROUND, // app background; each member can change theirs
  card: '#FFFFFF',
  ink: '#22302D', // main text
  inkSoft: '#4B635F', // secondary text, primary buttons
  inkMuted: '#5A6F6B',
  line: '#CFDCD9',
  outline: '#6B827E',
  selected: '#D3E2DF',
  me: DEFAULT_MY_COLOR, // your member color; each member can change it, unlike inkSoft on buttons
  partner: DEFAULT_MEMBER_COLORS[0], // the first other member's default color
  partnerSoft: '#F3E2F6',
  danger: '#C4372A',
  focus: '#2F6FDE',
  onDark: '#FFFFFF',
};

// Fonts are loaded in App.tsx. Each weight is its own family because custom fonts do not pick a
// weight from fontWeight reliably on Android.
const latinFonts = {
  display: 'JosefinSans-Regular',
  displayBold: 'JosefinSans-Bold',
  body: 'Figtree-Regular',
  bodyMedium: 'Figtree-Medium',
  bodySemiBold: 'Figtree-SemiBold',
  bodyBold: 'Figtree-Bold',
};

// Chinese text uses Huninn (jf open 粉圓), as the A Day site does. It has one weight. In the Chinese
// interface every text uses it; in English only text someone typed in Chinese does (see cjkText).
const HUNINN = 'Huninn';

export const fonts: typeof latinFonts =
  getLanguage() === 'zh-Hant'
    ? { display: HUNINN, displayBold: HUNINN, body: HUNINN, bodyMedium: HUNINN, bodySemiBold: HUNINN, bodyBold: HUNINN }
    : latinFonts;

export const fontFiles = {
  [latinFonts.display]: require('../../assets/fonts/JosefinSans-Regular.ttf'),
  [latinFonts.displayBold]: require('../../assets/fonts/JosefinSans-Bold.ttf'),
  [latinFonts.body]: require('../../assets/fonts/Figtree-Regular.ttf'),
  [latinFonts.bodyMedium]: require('../../assets/fonts/Figtree-Medium.ttf'),
  [latinFonts.bodySemiBold]: require('../../assets/fonts/Figtree-SemiBold.ttf'),
  [latinFonts.bodyBold]: require('../../assets/fonts/Figtree-Bold.ttf'),
  [HUNINN]: require('../../assets/fonts/Huninn-Regular.ttf'),
};

// Han characters, kana, bopomofo and full-width punctuation.
const CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/;

// For text people type (meal and trip names, list items): Huninn when it has Chinese in it,
// since the Latin fonts have no Chinese and Android would fall back to its system font.
export const cjkText = (text: string | undefined) => (text && CJK.test(text) ? { fontFamily: HUNINN } : null);

// How each meal type looks: icon stroke on the calendar, and the badge fill and text.
export const mealTypeLook: Record<MealType, { line: string; bg: string; fg: string }> = {
  [MealType.Cook]: { line: DEFAULT_LOOK.types[MealType.Cook].color, bg: '#6B3FA0', fg: '#FFFFFF' },
  [MealType.EatOut]: { line: DEFAULT_LOOK.types[MealType.EatOut].color, bg: '#2A7D4E', fg: '#FFFFFF' },
  [MealType.Leftovers]: { line: DEFAULT_LOOK.types[MealType.Leftovers].color, bg: '#F7A8CB', fg: '#22302D' },
  [MealType.NotSure]: { line: DEFAULT_LOOK.types[MealType.NotSure].color, bg: '#A35A1F', fg: '#FFFFFF' },
};

export const shoppingLook = { line: '#4B635F', bg: '#4B635F', fg: '#FFFFFF' };

// The data stores only a token; the design's Default, Blue, Mint, Peach and Lilac, in that order.
// Color1 is always white; the others are the default list tints, which members can change.
export const mealColorFill: Record<MealColor, string> = {
  [MealColor.Color1]: COLOR1_FILL,
  ...DEFAULT_LOOK.listColors,
};

// Press feedback, shared by every button (components/Tap.tsx) and the date circles.
export const press = { scale: 0.94, shade: 'rgba(10, 28, 22, 0.14)' };
