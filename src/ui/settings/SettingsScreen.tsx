import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Modal,
  PanResponder,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { can } from '../../calendar/permissions';
import { DEFAULT_LOOK, LIST_COLORS, type Look } from '../../model/appearanceDefaults';
import { DEFAULT_BACKGROUND, DEFAULT_MEMBER_COLORS, DEFAULT_MY_COLOR } from '../../model/appearanceDefaults';
import { MealColor, MealIcon, MealType, MemberPicture, type HexColor, type ListColor } from '../../model/mealPlan';
import type { Meal, Trip } from '../../model/mealPlan';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { fromHsl, toHsl } from './colorMath';
import { DayCell, type DayData } from '../calendar/MonthGrid';
import { Button } from '../components/Button';
import { Face } from '../components/Face';
import { EdgeSwipeBack } from '../components/gestures';
import { weekdayNames } from '../dates';
import { Notice } from '../components/Notice';
import { Tap } from '../components/Tap';
import { t, type TextKey } from '../i18n';
import { ChevronIcon, MealIconShape, MealTypeIcon } from '../icons';
import { defaultTypeLabel, faceBgOf, typeLabel, type People, type Person } from '../people';
import { colors, fonts } from '../theme';

const TYPES = [MealType.Cook, MealType.EatOut, MealType.Leftovers, MealType.NotSure];
const LIST_LABELS: Record<string, TextKey> = {
  [MealColor.Color2]: 'colorBlue',
  [MealColor.Color3]: 'colorMint',
  [MealColor.Color4]: 'colorPeach',
  [MealColor.Color5]: 'colorLilac',
};
const SUGGESTED: HexColor[] = [
  DEFAULT_BACKGROUND,
  DEFAULT_MY_COLOR,
  ...DEFAULT_MEMBER_COLORS,
  ...TYPES.map((type) => DEFAULT_LOOK.types[type].color),
  ...LIST_COLORS.map((c) => DEFAULT_LOOK.listColors[c]),
].filter((c, i, all) => all.indexOf(c) === i);
const ICONS: { icon: MealIcon; label: TextKey }[] = [
  { icon: MealIcon.Pot, label: 'iconPot' },
  { icon: MealIcon.Pan, label: 'iconPan' },
  { icon: MealIcon.ChefHat, label: 'iconHat' },
  { icon: MealIcon.Bowl, label: 'iconBowl' },
  { icon: MealIcon.Fork, label: 'iconFork' },
  { icon: MealIcon.Pizza, label: 'iconPizza' },
  { icon: MealIcon.Burger, label: 'iconBurger' },
  { icon: MealIcon.Drink, label: 'iconCup' },
  { icon: MealIcon.Container, label: 'iconBox' },
  { icon: MealIcon.Fridge, label: 'iconFridge' },
  { icon: MealIcon.Takeout, label: 'iconTakeout' },
  { icon: MealIcon.Apple, label: 'iconApple' },
  { icon: MealIcon.Nose, label: 'iconNose' },
  { icon: MealIcon.Paw, label: 'iconPaw' },
];
const PICTURES: { picture: MemberPicture; label: TextKey }[] = [
  { picture: MemberPicture.Letter, label: 'pictureLetter' },
  { picture: MemberPicture.Komodo, label: 'pictureKomodo' },
  { picture: MemberPicture.PlushKomodo, label: 'picturePlushKomodo' },
  { picture: MemberPicture.Iri, label: 'pictureIri' },
];
const isHex = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s);

type SettingsScreenProps = {
  people: People;
  look: Look;
  background: HexColor;
  onBackground: (color: HexColor) => void;
  onMemberColor: (uid: string, color: HexColor) => void;
  onPicture: (picture: MemberPicture) => void; // yours, shown to everyone in the calendar
  onTypeColor: (type: MealType, color: HexColor) => void;
  onTypeIcon: (type: MealType, icon: MealIcon) => void;
  onTypeName: (type: MealType, name: string) => void; // empty goes back to the built-in name // another type with this icon takes the old one // shared with everyone in the calendar
  onListColor: (color: ListColor, hex: HexColor) => void; // yours; others see it on your meals
  showTypeNames: boolean; // only for you
  onShowTypeNames: (on: boolean) => void;
  onReset: () => void; // the original look, shared and your own colours
  onUndoReset: () => void;
  onOpenLicenses: () => void;
  onOpenSupport: () => void;
  onSignOut: () => void;
  onCreateAccount?: () => void; // only for a guest
  onBack: () => void;
};

type Editing = {
  title: string;
  value: HexColor;
  onPick: (color: HexColor) => void;
  type?: MealType; // a meal type also picks its icon
  person?: Person; // you also pick your picture
};

// Settings: the colours of the app. Your background and the member colours are only for you;
// meal colours and list backgrounds change for everyone in the calendar, so viewers can't change them.
export function SettingsScreen(props: SettingsScreenProps) {
  const { people, look, background, onBack } = props;
  const { me, partner } = people;
  const canEditLook = can(people.myRole, 'editLook');
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);
  const edit = (
    title: string,
    value: HexColor,
    onPick: (color: HexColor) => void,
    type?: MealType,
    person?: Person,
  ) =>
    setEditing({
      title,
      value,
      type,
      person,
      onPick: (color) => {
        setCanUndo(false);
        onPick(color);
      },
    });

  return (
    <>
      <EdgeSwipeBack style={[styles.page, { backgroundColor: background }]} onBack={onBack}>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingTop: insets.top + 8,
            paddingBottom: insets.bottom + 32,
            paddingLeft: insets.left + 16,
            paddingRight: insets.right + 16,
          }}
        >
          <Tap accessibilityRole="button" onPress={onBack} style={styles.back}>
            <ChevronIcon direction="left" size={22} color={colors.ink} />
            <Text style={styles.backText}>{t('sharingLink')}</Text>
          </Tap>
          <Text accessibilityRole="header" style={styles.title}>
            {t('settingsTitle')}
          </Text>
          {props.onCreateAccount && (
            <View style={styles.guest}>
              <Notice title={t('guestSettingsTitle')} line={t('guestSettingsLine')}>
                <Button label={t('signUpButton')} onPress={props.onCreateAccount} />
              </Notice>
            </View>
          )}
          <Preview people={people} look={look} background={background} />

          <Section title={t('mainColors')} columns={3}>
            <Swatch
              label={t('backgroundLabel')}
              value={background}
              onPress={() => edit(t('backgroundLabel'), background, props.onBackground)}
            />
            <Swatch
              label={t('youLabel')}
              value={me.dot}
              face={me}
              onPress={() => edit(t('youLabel'), me.dot, (c) => props.onMemberColor(me.uid, c), undefined, me)}
            />
            {partner && (
              <Swatch
                label={partner.name}
                value={partner.dot}
                face={partner}
                pictureLocked // their picture is theirs to choose; you only pick the colour you see
                onPress={() => edit(partner.name, partner.dot, (c) => props.onMemberColor(partner.uid, c))}
              />
            )}
          </Section>

          <Section title={t('typeIcons')} columns={4}>
            {TYPES.map((type) => (
              <Swatch
                key={type}
                label={typeLabel(type)}
                value={look.types[type].color}
                icon={type}
                disabled={!canEditLook}
                onPress={() => edit(typeLabel(type), look.types[type].color, (c) => props.onTypeColor(type, c), type)}
              />
            ))}
          </Section>

          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchLabel}>{t('showTypeNames')}</Text>
              <Text style={styles.switchNote}>{t('showTypeNamesNote')}</Text>
            </View>
            <Switch
              accessibilityLabel={t('showTypeNames')}
              value={props.showTypeNames}
              onValueChange={props.onShowTypeNames}
              trackColor={{ true: colors.primary }}
            />
          </View>

          <Section title={t('listBackgrounds')} columns={4}>
            {LIST_COLORS.map((c) => (
              <Swatch
                key={c}
                label={t(LIST_LABELS[c])}
                value={me.listColors[c]}
                showLabel={false} // the colour says it; the names stay for screen readers
                onPress={() => edit(t(LIST_LABELS[c]), me.listColors[c], (hex) => props.onListColor(c, hex))}
              />
            ))}
          </Section>

          {partner && <Text style={styles.note}>{t('settingsNote', { name: partner.name })}</Text>}
          {/* Pushes the two quiet links to the bottom of the page when everything fits on screen. */}
          <View style={styles.bottomSpace} />
          <View style={styles.resetRow}>
            {canUndo ? (
              <Tap
                accessibilityRole="button"
                onPress={() => {
                  setCanUndo(false);
                  props.onUndoReset();
                }}
                style={styles.textButton}
              >
                <Text style={styles.textButtonText}>{t('undo')}</Text>
              </Tap>
            ) : (
              <Tap
                accessibilityRole="button"
                onPress={() => {
                  props.onReset();
                  setCanUndo(true);
                }}
                style={styles.textButton}
              >
                <Text style={styles.textButtonText}>{t('originalLook')}</Text>
              </Tap>
            )}
          </View>
          <View style={styles.footer}>
            <Tap accessibilityRole="link" onPress={props.onOpenLicenses} style={styles.licenses}>
              <Text style={styles.licensesText}>{t('licenses')}</Text>
            </Tap>
            <Tap accessibilityRole="link" onPress={props.onOpenSupport} style={styles.licenses}>
              <Text style={styles.licensesText}>{t('support')}</Text>
            </Tap>
            <Tap accessibilityRole="button" onPress={props.onSignOut} style={styles.licenses}>
              <Text style={styles.licensesText}>{t('signOut')}</Text>
            </Tap>
          </View>
        </ScrollView>
      </EdgeSwipeBack>
      {/* Beside the page, not in it: a Modal's touches also reach its parents, and dragging the
          slider would swipe the page back. */}
      {editing && (
        <ColorSheet
          editing={editing}
          look={look}
          me={me}
          partnerName={partner?.name}
          onPicture={props.onPicture}
          onName={(name) => {
            setCanUndo(false);
            if (editing.type) props.onTypeName(editing.type, name);
          }}
          onIcon={(icon) => {
            setCanUndo(false);
            if (editing.type) props.onTypeIcon(editing.type, icon);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function Section({ title, columns, children }: { title: string; columns: number; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      <View style={styles.grid}>
        {(Array.isArray(children) ? children.flat() : [children]).filter(Boolean).map((child, i) => (
          <View key={i} style={{ width: `${100 / columns}%` }}>
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}

type SwatchProps = {
  label: string; // also what screen readers say when the name isn't shown
  value: HexColor;
  icon?: MealType;
  disabled?: boolean;
  showLabel?: boolean;
  face?: Person; // their initial or picture, on their colour
  pictureLocked?: boolean; // shows someone else's picture, which only they can change
  onPress: () => void;
};

// A round colour with its name below, as in the design.
function Swatch({ label, value, icon, disabled, showLabel = true, face, pictureLocked, onPress }: SwatchProps) {
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={t(face && !pictureLocked ? 'changePictureOf' : 'changeColorOf', { name: label })}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      shade={false}
      onPress={onPress}
      style={styles.swatchButton}
    >
      {face ? (
        // A picture sits on a pale tint, so a ring in the colour itself shows which colour it is.
        <Face
          person={face}
          style={[styles.swatch, face.picture !== MemberPicture.Letter && { borderWidth: 3, borderColor: value }]}
          textStyle={styles.swatchInitial}
        />
      ) : (
        <View style={[styles.swatch, icon ? styles.iconSwatch : { backgroundColor: value }]}>
          {icon && <MealTypeIcon type={icon} size={26} color={value} />}
        </View>
      )}
      {showLabel && (
        <Text numberOfLines={1} style={styles.swatchLabel}>
          {label}
        </Text>
      )}
    </Tap>
  );
}

type Doc<T> = T & { id: string };
const fakeMeal = (owner: string, type: MealType, backgroundColor = MealColor.Color1) =>
  ({ id: `${owner}-${type}`, ownerUid: owner, type, backgroundColor, name: '', items: {} }) as unknown as Doc<Meal>;
const fakeTrips = (owner: string) =>
  [{ id: `${owner}-trip`, ownerUid: owner, name: '', items: {} }] as unknown as Doc<Trip>[];

// A week's first five days drawn as the calendar draws them, in your colours: your plans with their
// backgrounds, your partner's plan in the corner, and shopping trips, yours, theirs and both.
function Preview({ people, look, background }: { people: People; look: Look; background: HexColor }) {
  const me = people.me.uid;
  const them = people.partner?.uid ?? '';
  const days: DayData[] = [
    {
      mine: fakeMeal(me, MealType.Cook, MealColor.Color2),
      theirs: fakeMeal(them, MealType.EatOut),
      myTrips: [],
      theirTrips: [],
    },
    { mine: fakeMeal(me, MealType.EatOut), myTrips: fakeTrips(me), theirTrips: [] },
    { mine: fakeMeal(me, MealType.Leftovers, MealColor.Color3), myTrips: [], theirTrips: fakeTrips(them) },
    { mine: fakeMeal(me, MealType.NotSure, MealColor.Color4), myTrips: fakeTrips(me), theirTrips: fakeTrips(them) },
    {
      mine: fakeMeal(me, MealType.Cook, MealColor.Color5),
      theirs: fakeMeal(them, MealType.Leftovers),
      myTrips: [],
      theirTrips: [],
    },
  ].map((d) => (people.partner ? d : { ...d, theirs: undefined, theirTrips: [] }));
  const names = weekdayNames();
  return (
    <View accessible accessibilityLabel={t('previewLook')} style={[styles.preview, { backgroundColor: background }]}>
      <View style={styles.previewDays} pointerEvents="none">
        {days.map((data, i) => (
          <View key={i} style={styles.previewCol}>
            <Text style={styles.previewWeekday}>{names[i]}</Text>
            <DayCell
              cell={{ key: `2024-01-0${i + 1}`, day: 12 + i, inMonth: true }}
              isToday={false}
              glows={false}
              data={data}
              people={people}
              look={look}
              background={background}
              width={56}
              height={58}
              onPress={() => {}}
            />
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        {[people.me, people.partner].map(
          (p, i) =>
            p && (
              // A small plate, like the plans in the day pop-up: a ring in the person's colour.
              <View key={p.uid} style={styles.plate}>
                <View style={[styles.plateRing, { borderColor: p.dot }]}>
                  <View style={styles.plateLine}>
                    <Face person={p} style={styles.plateFace} textStyle={styles.plateInitial} />
                    <Text style={styles.chipText}>{i === 0 ? t('youLabel') : p.name}</Text>
                  </View>
                </View>
              </View>
            ),
        )}
      </View>
    </View>
  );
}

// Pick a suggested colour, which shows at once, or type a colour code. Done closes the sheet.
type ColorSheetProps = {
  editing: Editing;
  look: Look;
  me: Person;
  partnerName?: string;
  onPicture: (picture: MemberPicture) => void;
  onIcon: (icon: MealIcon) => void;
  onName: (name: string) => void;
  onClose: () => void;
};

function ColorSheet({ editing, look, me, partnerName, onIcon, onName, onPicture, onClose }: ColorSheetProps) {
  // A meal type's name: tap the title to rename it. Saved after a pause in typing, and on Done.
  const type = editing.type;
  const [name, setName] = useState(type ? (look.types[type].name ?? '') : '');
  const savedName = useRef(name);
  const saveName = (next: string) => {
    if (next.trim() === savedName.current.trim()) return;
    savedName.current = next;
    onName(next);
  };
  useEffect(() => {
    if (!type) return;
    const timer = setTimeout(() => saveName(name), 800);
    return () => clearTimeout(timer);
  });
  // The first tab is a meal type's icon, or your picture.
  const firstTab = editing.type ? 'iconTab' : editing.person ? 'pictureTab' : null;
  const [tab, setTab] = useState<'icon' | 'color'>(firstTab ? 'icon' : 'color');
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState(editing.value.toUpperCase());
  const [code, setCode] = useState(editing.value.toUpperCase());
  const pick = (color: HexColor) => {
    const next = color.toUpperCase();
    setValue(next);
    setCode(next);
    if (next !== value) editing.onPick(next);
  };
  // The page behind darkens in place while the sheet slides up: 0 is closed, 1 is open.
  const open = useRef(new Animated.Value(0)).current;
  const [height, setHeight] = useState(useWindowDimensions().height); // the sheet's own, once measured
  useEffect(() => {
    Animated.timing(open, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [open]);
  const done = () => {
    if (type) saveName(name);
    if (isHex(code)) pick(code);
    Animated.timing(open, {
      toValue: 0,
      duration: 220,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => finished && onClose());
  };
  const slide = open.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  return (
    <Modal transparent animationType="none" onRequestClose={done}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: open }]}>
        <Tap
          accessibilityRole="button"
          accessibilityLabel={t('close')}
          shade={false}
          scale={1} // a full-screen backdrop must not shrink: it showed as a dark box while closing
          onPress={done}
          style={styles.scrim}
        />
      </Animated.View>
      <Animated.View
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
        style={[styles.sheet, { paddingBottom: insets.bottom + 24, transform: [{ translateY: slide }] }]}
        accessibilityLabel={editing.title}
      >
        <View style={styles.sheetTop}>
          {type ? (
            <TextInput
              accessibilityLabel={t('typeNameLabel', { name: defaultTypeLabel(type) })}
              value={name}
              placeholder={defaultTypeLabel(type)}
              placeholderTextColor={colors.ink}
              onChangeText={setName}
              onBlur={() => saveName(name)}
              maxLength={30}
              returnKeyType="done"
              style={[styles.sheetTitle, styles.nameInput]}
            />
          ) : (
            <Text accessibilityRole="header" style={styles.sheetTitle}>
              {editing.title}
            </Text>
          )}
          <Tap accessibilityRole="button" onPress={done} style={styles.doneButton}>
            <Text style={styles.doneText}>{t('done')}</Text>
          </Tap>
        </View>
        {firstTab && (
          <View style={styles.tabs}>
            {(['icon', 'color'] as const).map((k) => (
              <Tap
                key={k}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === k }}
                onPress={() => setTab(k)}
                style={[styles.tab, { backgroundColor: tab === k ? colors.primary : colors.selected }]}
              >
                <Text style={[styles.tabText, tab === k && styles.tabTextOn]}>
                  {t(k === 'icon' ? firstTab : 'colorTab')}
                </Text>
              </Tap>
            ))}
          </View>
        )}
        {tab === 'icon' && editing.type && (
          <View style={styles.icons} accessibilityLabel={t('iconTab')}>
            {ICONS.map(({ icon, label }) => {
              const type = editing.type!;
              const on = look.types[type].icon === icon;
              // Which other type has this icon now: picking it swaps the two.
              const usedBy = TYPES.find((other) => other !== type && look.types[other].icon === icon);
              return (
                <Tap
                  key={icon}
                  accessibilityRole="radio"
                  accessibilityLabel={usedBy ? `${t(label)}, ${typeLabel(usedBy)}` : t(label)}
                  accessibilityState={{ selected: on }}
                  shade={false}
                  onPress={() => onIcon(icon)}
                  style={styles.iconCell}
                >
                  <View
                    style={[styles.iconPick, on && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                  >
                    <MealIconShape icon={icon} size={26} color={on ? colors.onDark : value} />
                  </View>
                  <Text numberOfLines={1} style={styles.usedBy}>
                    {usedBy ? typeLabel(usedBy) : ''}
                  </Text>
                </Tap>
              );
            })}
          </View>
        )}
        {tab === 'icon' && editing.person && (
          <>
            <View style={styles.pictures} accessibilityLabel={t('pictureTab')}>
              {PICTURES.map(({ picture, label }) => {
                const on = me.picture === picture;
                const name = t(label, { initial: me.initial });
                return (
                  <Tap
                    key={picture}
                    accessibilityRole="radio"
                    accessibilityLabel={name}
                    accessibilityState={{ selected: on }}
                    shade={false}
                    onPress={() => onPicture(picture)}
                    style={styles.pictureCell}
                  >
                    <View style={[styles.pictureRing, on && styles.pictureRingOn]}>
                      <Face
                        person={{ ...me, picture, faceBg: faceBgOf(value, picture) }}
                        style={styles.picturePick}
                        textStyle={styles.pictureInitial}
                        letterBg={value}
                      />
                    </View>
                    <Text style={[styles.pictureName, on && styles.pictureNameOn]}>
                      {name}
                    </Text>
                  </Tap>
                );
              })}
            </View>
            <Text style={styles.pictureNote}>
              {partnerName ? t('pictureNoteShared', { name: partnerName }) : t('pictureNote')}
            </Text>
          </>
        )}
        {tab === 'color' && (
          <>
            <View style={styles.suggested} accessibilityLabel={t('suggestedColors')}>
              {SUGGESTED.map((c) => {
                const on = c.toLowerCase() === value.toLowerCase();
                return (
                  <Tap
                    key={c}
                    accessibilityRole="radio"
                    accessibilityLabel={c}
                    accessibilityState={{ selected: on }}
                    shade={false}
                    onPress={() => pick(c)}
                    style={styles.pickCell}
                  >
                    <View style={[styles.pick, { backgroundColor: c }, on && styles.pickOn]} />
                  </Tap>
                );
              })}
            </View>
            <LightSlider value={isHex(code) ? code : value} onChange={pick} />
            <View style={styles.codeRow}>
              <View style={[styles.codePreview, { backgroundColor: isHex(code) ? code : value }]} />
              <TextInput
                accessibilityLabel={t('colorCode')}
                value={code}
                onChangeText={(s) => setCode((s.startsWith('#') ? s : '#' + s).toUpperCase().slice(0, 7))}
                onSubmitEditing={() => isHex(code) && pick(code)}
                autoCapitalize="characters"
                autoCorrect={false}
                style={styles.codeInput}
              />
            </View>
          </>
        )}
      </Animated.View>
    </Modal>
  );
}

// "Dark to light": the same colour, lighter or darker. Drag or tap along the bar.
function LightSlider({ value, onChange }: { value: HexColor; onChange: (color: HexColor) => void }) {
  const [h, sat, l] = toHsl(value);
  const [width, setWidth] = useState(1);
  const MIN = 0.12;
  const MAX = 0.94;
  const at = (x: number) => fromHsl(h, sat, MIN + Math.max(0, Math.min(1, x / width)) * (MAX - MIN));
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => onChange(at(e.nativeEvent.locationX)),
    onPanResponderMove: (e) => onChange(at(e.nativeEvent.locationX)),
  });
  const pos = Math.max(0, Math.min(1, (l - MIN) / (MAX - MIN))) * width;
  return (
    <View style={styles.light}>
      <Text style={styles.lightLabel}>{t('darkToLight')}</Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('darkToLight')}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          onChange(
            fromHsl(
              h,
              sat,
              Math.max(MIN, Math.min(MAX, l + (e.nativeEvent.actionName === 'increment' ? 0.06 : -0.06))),
            ),
          )
        }
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={styles.track}
        {...pan.panHandlers}
      >
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id="light" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={fromHsl(h, sat, MIN)} />
              <Stop offset="0.5" stopColor={fromHsl(h, sat, (MIN + MAX) / 2)} />
              <Stop offset="1" stopColor={fromHsl(h, sat, MAX)} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" rx="14" fill="url(#light)" />
        </Svg>
        <View pointerEvents="none" style={[styles.thumb, { left: pos - 16 }]} />
      </View>
    </View>
  );
}

const ring = { borderWidth: 1.5, borderColor: 'rgba(18, 36, 30, 0.16)' };

const styles = StyleSheet.create({
  guest: { marginTop: 8, marginBottom: 16 },
  page: { ...StyleSheet.absoluteFill, zIndex: 21, elevation: 21 }, // over the sharing page it opens from
  back: {
    alignSelf: 'flex-start',
    height: 44,
    paddingRight: 12,
    marginLeft: -6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: 22,
  },
  backText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink },
  title: {
    marginTop: 8,
    marginHorizontal: 8,
    fontFamily: fonts.displayBold,
    fontSize: 30,
    lineHeight: 38,
    color: colors.ink,
  },
  preview: {
    marginTop: 8,
    paddingTop: 10,
    paddingHorizontal: 12,
    paddingBottom: 14,
    borderRadius: 26,
    ...ring,
    borderWidth: 1,
    borderColor: 'rgba(18, 36, 30, 0.1)',
    gap: 14,
  },
  previewDays: { flexDirection: 'row', justifyContent: 'space-between' },
  previewCol: { alignItems: 'center' },
  previewWeekday: { fontFamily: fonts.bodySemiBold, fontSize: 12, lineHeight: 18, color: colors.inkSoft },
  legend: { flexDirection: 'row', gap: 8 },
  plate: {
    padding: 2,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    shadowColor: colors.shadowRaised,
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  plateRing: { borderRadius: 15, borderWidth: 2 },
  plateLine: {
    margin: 2,
    height: 22,
    paddingLeft: 2,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: 'center',
  },
  chipText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.ink },
  plateFace: { width: 18, height: 18, borderRadius: 9 },
  plateInitial: { fontFamily: fonts.bodyBold, fontSize: 10 },
  section: { marginTop: 16, marginHorizontal: 8 },
  sectionTitle: { marginBottom: 8, fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 22, color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  swatchButton: { paddingVertical: 4, borderRadius: 16, alignItems: 'center', gap: 6 },
  swatch: { width: 48, height: 48, borderRadius: 24, ...ring, alignItems: 'center', justifyContent: 'center' },
  iconSwatch: { backgroundColor: colors.card },
  swatchInitial: { fontFamily: fonts.bodyBold, fontSize: 20 },
  swatchLabel: { maxWidth: '100%', fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.ink },
  note: {
    marginTop: 14,
    marginHorizontal: 8,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  switchRow: { marginTop: 12, marginHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchText: { flex: 1, gap: 2 },
  switchLabel: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: colors.ink },
  switchNote: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.inkSoft },
  resetRow: { marginTop: 4, alignItems: 'center' },
  textButton: { height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' },
  textButtonText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.inkSoft },
  footer: { marginTop: 12, flexDirection: 'row', justifyContent: 'center', gap: 8 },
  licenses: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    justifyContent: 'center',
  },
  licensesText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.inkSoft },
  scrim: { flex: 1, backgroundColor: colors.scrim },
  bottomSpace: { flexGrow: 1, minHeight: 24 },
  sheet: {
    marginTop: 'auto', // at the bottom, over the scrim, which also shows around the rounded corners
    paddingTop: 16,
    paddingHorizontal: 20,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    backgroundColor: colors.card,
  },
  sheetTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sheetTitle: {
    flexShrink: 1,
    marginLeft: 4,
    fontFamily: fonts.displayBold,
    fontSize: 25,
    lineHeight: 30,
    color: colors.ink,
  },
  // Looks like the title, with a dotted line under it so it reads as something to tap and type.
  nameInput: {
    flex: 1,
    paddingVertical: 2,
    paddingHorizontal: 0,
    borderBottomWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.line,
  },
  doneButton: { height: 44, paddingHorizontal: 12, borderRadius: 22, justifyContent: 'center' },
  doneText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.inkSoft },
  suggested: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 },
  pickCell: { width: `${100 / 6}%`, height: 50, alignItems: 'center', justifyContent: 'center' },
  pick: { width: 40, height: 40, borderRadius: 20, ...ring },
  pickOn: { borderWidth: 3, borderColor: colors.ink },
  tabs: { marginTop: 12, flexDirection: 'row', gap: 8 },
  tab: {
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 20,
    justifyContent: 'center',
    backgroundColor: colors.selected,
  },
  tabText: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.ink },
  tabTextOn: { color: colors.onDark },
  icons: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 },
  iconCell: { width: '25%', alignItems: 'center', gap: 2 },
  iconPick: { width: 52, height: 52, borderRadius: 26, ...ring, alignItems: 'center', justifyContent: 'center' },
  pictures: { marginTop: 20, flexDirection: 'row' },
  pictureCell: { flex: 1, alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 2 },
  pictureRing: { width: '100%', maxWidth: 80, aspectRatio: 1, padding: 3, borderRadius: 40, borderWidth: 3, borderColor: 'transparent' },
  pictureRingOn: { borderColor: colors.ink },
  picturePick: { flex: 1, borderRadius: 34 },
  pictureInitial: { fontFamily: fonts.displayBold, fontSize: 32, lineHeight: 38, paddingTop: 5 },
  pictureName: { width: '100%', textAlign: 'center', fontFamily: fonts.body, fontSize: 14, lineHeight: 18, color: colors.ink },
  pictureNameOn: { fontFamily: fonts.bodyBold },
  pictureNote: { marginTop: 18, marginHorizontal: 4, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  usedBy: { height: 15, fontFamily: fonts.body, fontSize: 12, lineHeight: 15, color: colors.inkSoft },
  light: { marginTop: 14, gap: 8 },
  lightLabel: { fontFamily: fonts.bodySemiBold, fontSize: 14, lineHeight: 20, color: colors.ink },
  track: { height: 28, borderRadius: 14, justifyContent: 'center' },
  thumb: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: colors.card,
    boxShadow: '0 0 0 1.5px #22302D',
  },
  codeRow: { marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 10 },
  codePreview: { width: 48, height: 48, borderRadius: 24, ...ring },
  codeInput: {
    flex: 1,
    minWidth: 0,
    height: 48,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: colors.outline,
    borderRadius: 24,
    backgroundColor: colors.card,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
  },
});
