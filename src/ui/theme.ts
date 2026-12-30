import { MealColor, MealType } from '../model/mealPlan';
import { getLanguage } from './i18n';

// Colors and type from the design canvas "Meal plan app design".

export const colors = {
  page: '#E8F3F1', // app background
  card: '#FFFFFF',
  ink: '#22302D', // main text
  inkSoft: '#4B635F', // secondary text
  inkMuted: '#5A6F6B',
  // Filled buttons, checked boxes and chosen options. The same green as your default member colour,
  // but its own name: when you change your colour (PR #13), buttons keep this one.
  primary: '#4B635F',
  line: '#CFDCD9', // card edges
  divider: '#D9E5E2', // between rows, and above the tab bar and the add bar
  outline: '#6B827E',
  selected: '#D3E2DF', // also the table cloth
  clothLine: '#96B1AC', // the stripes along the table cloth
  // Member colours: defaults until PR #13's appearance settings provide them.
  me: '#4B635F',
  partner: '#EACAEE',
  partnerSoft: '#F3E2F6',
  danger: '#C4372A', // error text and the swipe-to-delete background
  dangerText: '#A3261B', // red text buttons that end something: delete, stop sharing, leave
  dangerSoft: '#FCE3E0', // the soft red tag a meal card shows as you push it off to delete it
  focus: '#2F6FDE',
  onDark: '#FFFFFF',
  // Shadows: raised layers that float over the page (pop-ups, menus, the + button), and cards
  // resting on it.
  shadowRaised: '#0A1C16',
  shadowCard: '#12241E',
  // Dimming behind a layer: pop-ups and dialogs that need an answer, and light menus from a button.
  scrim: 'rgba(10, 28, 22, 0.5)',
  scrimLight: 'rgba(10, 28, 22, 0.12)',
  // The halo around the date the day card is showing.
  glow: 'rgba(75, 99, 95, 0.55)',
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
  [MealType.Cook]: { line: '#6B3FA0', bg: '#6B3FA0', fg: '#FFFFFF' },
  [MealType.EatOut]: { line: '#2A7D4E', bg: '#2A7D4E', fg: '#FFFFFF' },
  [MealType.Leftovers]: { line: '#DB4C93', bg: '#F7A8CB', fg: '#22302D' },
  [MealType.NotSure]: { line: '#A35A1F', bg: '#A35A1F', fg: '#FFFFFF' },
};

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
