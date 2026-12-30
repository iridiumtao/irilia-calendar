import {
  COLOR1_FILL,
  DEFAULT_BACKGROUND,
  DEFAULT_LOOK,
  DEFAULT_MEMBER_COLORS,
  DEFAULT_MY_COLOR,
} from '../model/appearanceDefaults';
import { MealColor, MealType } from '../model/mealPlan';
import { getLanguage } from './i18n';
import { fromHsl, toHsl } from './settings/colorMath';

// Colors and type from the design canvas "Meal plan app design". Colors people can change in settings
// (background, members, meal types, list tints) come from src/model/appearanceDefaults.ts, so the
// first screen and 「恢復原本樣子」 match; the rest here are fixed interface colors.

export const colors = {
  page: DEFAULT_BACKGROUND as string, // app background; each member can change theirs (MainScreen sets it)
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
  // Member colours: the defaults from src/model/appearanceDefaults.ts until the screens read each
  // member's own colour (resolveThemeColors).
  me: DEFAULT_MY_COLOR, // your member colour; each member can change it, unlike primary on buttons
  partner: DEFAULT_MEMBER_COLORS[0], // the first other member's default colour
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
const ORIGINAL_TYPE_LOOK = () => ({ ...mealTypeLook });
export const mealTypeLook: Record<MealType, { line: string; bg: string; fg: string }> = {
  [MealType.Cook]: { line: DEFAULT_LOOK.types[MealType.Cook].color, bg: '#6B3FA0', fg: '#FFFFFF' },
  [MealType.EatOut]: { line: DEFAULT_LOOK.types[MealType.EatOut].color, bg: '#2A7D4E', fg: '#FFFFFF' },
  [MealType.Leftovers]: { line: DEFAULT_LOOK.types[MealType.Leftovers].color, bg: '#F7A8CB', fg: '#22302D' },
  [MealType.NotSure]: { line: DEFAULT_LOOK.types[MealType.NotSure].color, bg: '#A35A1F', fg: '#FFFFFF' },
};

// The data stores only a token; the design's Default, Blue, Mint, Peach and Lilac, in that order.
// Color1 is always white; the others are the default list tints, which members can change.
export const mealColorFill: Record<MealColor, string> = {
  [MealColor.Color1]: COLOR1_FILL,
  ...DEFAULT_LOOK.listColors,
};

const originalTypeLook = ORIGINAL_TYPE_LOOK();

// Puts the calendar's shared look (settings) into the tables above. Screens read them while
// drawing, and MainScreen draws again whenever the look changes. Kept simple for one family's app.
export function applyLook(look: { types: Record<MealType, { color: string }>; listColors: Record<string, string> }) {
  for (const type of Object.keys(mealTypeLook) as MealType[]) {
    const color = look.types[type].color;
    mealTypeLook[type] =
      color === DEFAULT_LOOK.types[type].color
        ? originalTypeLook[type] // the design's own badge colours
        : { line: color, bg: color, fg: inkFor(color) };
  }
  Object.assign(mealColorFill, look.listColors);
}

const inkFor = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6
    ? colors.ink
    : colors.onDark;
};

// The colours drawn from the page background: the table cloth and its stripes, the green of filled
// buttons, checked boxes and chosen options, and the halo of the chosen date. With the default
// background they are the design's own; with another they keep the same relation to it: the same
// hue shift and share of its saturation, the cloth the same step darker (lighter on a dark page),
// and the buttons the same lightness, so white text on them stays readable.
const FROM_BACKGROUND = {
  primary: colors.primary,
  selected: colors.selected,
  clothLine: colors.clothLine,
};

export function backgroundColors(background: string) {
  if (background.toUpperCase() === DEFAULT_BACKGROUND.toUpperCase()) return { ...FROM_BACKGROUND };
  const [h, s, l] = toHsl(background);
  const [dh, ds, dl] = toHsl(DEFAULT_BACKGROUND);
  const darker = l >= 0.5 ? 1 : -1;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const follow = (color: string, keepLightness: boolean) => {
    const [ch, cs, cl] = toHsl(color);
    return fromHsl((h + ch - dh + 360) % 360, clamp((s * cs) / ds), keepLightness ? cl : clamp(l - darker * (dl - cl)));
  };
  return {
    primary: follow(FROM_BACKGROUND.primary, true),
    selected: follow(FROM_BACKGROUND.selected, false),
    clothLine: follow(FROM_BACKGROUND.clothLine, false),
  };
}

// Sets the page colour and the colours drawn from it. MainScreen calls it before drawing, so screens
// that read them while drawing (not from a StyleSheet made at start) follow the background.
export function applyBackground(background: string) {
  const derived = backgroundColors(background);
  const n = parseInt(derived.primary.slice(1), 16);
  Object.assign(colors, derived, {
    page: background,
    glow: `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0.55)`,
  });
}

// Press feedback, shared by every button (components/Tap.tsx) and the date circles.
export const press = {
  scale: 0.94,
  shade: 'rgba(10, 28, 22, 0.14)',
  // The meal type circles in the day pop-up: small and tapped often, so they press deeper and darker.
  deepScale: 0.8,
  deepShade: 'rgba(10, 28, 22, 0.24)',
};
