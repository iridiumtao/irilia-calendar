import { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MealColor, MealType, type Item, type Meal } from '../../model/mealPlan';
import { Paws } from '../components/Paws';
import { Tap } from '../components/Tap';
import { t, type TextKey } from '../i18n';
import { CheckIcon, ChevronIcon, CloseIcon, MealTypeIcon } from '../icons';
import { mealTitle, typeLabel, type Person } from '../people';
import { colors, fonts, mealColorFill, mealTypeLook, press } from '../theme';

const TYPES = [MealType.Cook, MealType.EatOut, MealType.Leftovers, MealType.NotSure];

const COLORS: { color: MealColor; label: TextKey }[] = [
  { color: MealColor.Color1, label: 'colorDefault' },
  { color: MealColor.Color2, label: 'colorBlue' },
  { color: MealColor.Color3, label: 'colorMint' },
  { color: MealColor.Color4, label: 'colorPeach' },
  { color: MealColor.Color5, label: 'colorLilac' },
];

// Wait this long after the last keystroke before saving the name, so typing is not a write per letter.
const NAME_SAVE_DELAY = 600;

type MealListScreenProps = {
  meal: Meal;
  owner: Person;
  mine: boolean; // only your own meal's colour can change, as in the design
  canEdit: boolean;
  backLabel: string;
  onBack: () => void;
  onRename: (name: string) => void;
  onType: (type: MealType) => void;
  onColor: (color: MealColor) => void;
  onAdd: (text: string) => void;
  onToggle: (itemId: string, done: boolean) => void;
  onRemove: (itemId: string) => void;
  onDelete: () => void;
};

export function MealListScreen(props: MealListScreenProps) {
  const { meal, owner, mine, canEdit, backLabel, onBack, onAdd, onToggle, onRemove, onDelete, onType } = props;
  const insets = useSafeAreaInsets();
  const [choosingType, setChoosingType] = useState(false);
  const [entry, setEntry] = useState('');
  const cardTop = insets.top + 60;
  const coloured = meal.backgroundColor !== MealColor.Color1;
  const items = sortedItems(meal.items);

  // Android's back button goes back to the day, like the on-screen back button.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (choosingType) setChoosingType(false);
      else onBack();
      return true;
    });
    return () => sub.remove();
  }, [choosingType, onBack]);

  const add = () => {
    const text = entry.trim();
    if (!text) return;
    onAdd(text);
    setEntry('');
  };

  return (
    <KeyboardAvoidingView
      style={[styles.page, { backgroundColor: mealColorFill[meal.backgroundColor] }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      accessibilityLabel={`${owner.name}, ${mealTitle(meal)}`}
    >
      <View style={[styles.top, { paddingTop: insets.top }]}>
        {/* The table cloth band behind the title card. */}
        <View
          style={[
            styles.cloth,
            { top: cardTop + 13, backgroundColor: coloured ? 'rgba(255, 255, 255, 0.5)' : colors.selected },
          ]}
        >
          <View style={[styles.clothLine, { top: 7 }]} />
          <View style={[styles.clothLine, { top: 63 }]} />
        </View>

        <View style={styles.topRow}>
          <Tap
            accessibilityRole="button"
            accessibilityLabel={t('backTo', { date: backLabel })}
            onPress={onBack}
            style={styles.back}
          >
            <ChevronIcon direction="left" size={22} color={colors.ink} />
            <Text style={styles.backText}>{backLabel}</Text>
          </Tap>
          {mine && canEdit && <ColorPicker value={meal.backgroundColor} onPick={props.onColor} />}
        </View>

        <View style={[styles.titleCard, { marginRight: mine ? 24 : 44 }]}>
          <View style={[styles.ringColor, { borderColor: owner.dot }]}>
            <View style={styles.ringLine}>
              {canEdit ? (
                <NameInput name={meal.name} onRename={props.onRename} />
              ) : (
                <Text accessibilityRole="header" numberOfLines={2} style={styles.name}>
                  {mealTitle(meal)}
                </Text>
              )}
            </View>
          </View>
          <TypeBadge
            meal={meal}
            owner={owner}
            canEdit={canEdit}
            open={choosingType}
            onPress={() => setChoosingType((v) => !v)}
          />
        </View>
        {!mine && <Paws top={cardTop + 13} width={58} />}
      </View>

      <ScrollView style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
        {items.map(([id, item]) => (
          <ItemRow
            key={id}
            item={item}
            canEdit={canEdit}
            onToggle={() => onToggle(id, !item.done)}
            onRemove={() => onRemove(id)}
          />
        ))}
        {items.length === 0 && <Text style={styles.empty}>{t('noSteps')}</Text>}
        {canEdit && (
          <Tap accessibilityRole="button" onPress={onDelete} style={styles.delete}>
            <Text style={styles.deleteText}>{t('deleteList')}</Text>
          </Tap>
        )}
      </ScrollView>

      {canEdit && (
        <View style={[styles.entryBar, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          <TextInput
            accessibilityLabel={t('addStep')}
            placeholder={t('addStep')}
            placeholderTextColor={colors.inkMuted}
            value={entry}
            onChangeText={setEntry}
            onSubmitEditing={add}
            submitBehavior="submit"
            returnKeyType="done"
            style={styles.entry}
          />
          <Tap accessibilityRole="button" onPress={add} style={styles.addButton}>
            <Text style={styles.addText}>{t('add')}</Text>
          </Tap>
        </View>
      )}

      {choosingType && (
        <TypeChooser
          current={meal.type}
          owner={owner}
          top={cardTop - 9}
          onClose={() => setChoosingType(false)}
          onPick={(type) => {
            setChoosingType(false);
            if (type !== meal.type) onType(type);
          }}
        />
      )}
    </KeyboardAvoidingView>
  );
}

// Items in the order they were added. addedAt is the adding phone's clock, only for ordering.
function sortedItems(items: Record<string, Item>): [string, Item][] {
  const millis = (item: Item) => item.addedAt?.toMillis?.() ?? 0;
  return Object.entries(items).sort(([, a], [, b]) => millis(a) - millis(b));
}

// Keeps what you type and saves it after a short pause, and once more when you leave the page.
function NameInput({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [text, setText] = useState(name);
  const saved = useRef(name);
  const focused = useRef(false);
  const latest = useRef({ text, onRename });
  latest.current = { text, onRename };

  // Someone else renamed it: show their name unless you are typing.
  useEffect(() => {
    if (!focused.current) {
      setText(name);
      saved.current = name;
    }
  }, [name]);

  useEffect(() => {
    if (text === saved.current) return;
    const timer = setTimeout(() => {
      saved.current = text;
      onRename(text);
    }, NAME_SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [text, onRename]);

  useEffect(
    () => () => {
      const { text: last, onRename: rename } = latest.current;
      if (last !== saved.current) rename(last);
    },
    [],
  );

  return (
    <TextInput
      accessibilityLabel={t('mealName')}
      placeholder={t('mealNamePlaceholder')}
      placeholderTextColor={colors.inkMuted}
      value={text}
      onChangeText={setText}
      onFocus={() => (focused.current = true)}
      onBlur={() => (focused.current = false)}
      returnKeyType="done"
      style={[styles.name, styles.nameInput]}
    />
  );
}

function TypeBadge(props: { meal: Meal; owner: Person; canEdit: boolean; open: boolean; onPress: () => void }) {
  const { meal, owner, canEdit, open, onPress } = props;
  const icon = <MealTypeIcon type={meal.type} size={26} color={mealTypeLook[meal.type].line} strokeWidth={2} />;
  if (!canEdit) {
    return (
      <View style={[styles.badge, { borderColor: owner.dot }]} accessible={false}>
        {icon}
      </View>
    );
  }
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={t('changeType', { type: typeLabel(meal.type) })}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={[styles.badge, { borderColor: owner.dot }]}
    >
      {icon}
    </Tap>
  );
}

// The design's column of types that opens from the badge: the current one first.
function TypeChooser(props: {
  current: MealType;
  owner: Person;
  top: number;
  onClose: () => void;
  onPick: (type: MealType) => void;
}) {
  const { current, owner, top, onClose, onPick } = props;
  return (
    <>
      <Pressable
        style={styles.chooserBackdrop}
        accessibilityRole="button"
        accessibilityLabel={t('closeTypes')}
        onPress={onClose}
      />
      <View style={[styles.chooser, { top, borderColor: owner.dot }]}>
        <Tap
          accessibilityRole="button"
          accessibilityLabel={t('keepType', { type: typeLabel(current) })}
          onPress={onClose}
          style={styles.chooserItem}
          shadeRadius={21}
        >
          <MealTypeIcon type={current} size={24} color={mealTypeLook[current].line} strokeWidth={2} />
        </Tap>
        <View style={styles.chooserLine} />
        {TYPES.filter((type) => type !== current).map((type) => (
          <Tap
            key={type}
            accessibilityRole="button"
            accessibilityLabel={typeLabel(type)}
            onPress={() => onPick(type)}
            style={[styles.chooserItem, styles.chooserOther]}
            shadeRadius={21}
          >
            <MealTypeIcon type={type} size={24} color={mealTypeLook[type].line} strokeWidth={2} />
          </Tap>
        ))}
      </View>
    </>
  );
}

function ColorPicker({ value, onPick }: { value: MealColor; onPick: (color: MealColor) => void }) {
  return (
    <View style={styles.colors} accessibilityLabel={t('backgroundColor')}>
      {COLORS.map(({ color, label }) => {
        const on = color === value;
        return (
          <Tap
            key={color}
            shade={false}
            accessibilityRole="radio"
            accessibilityLabel={t(label)}
            accessibilityState={{ selected: on }}
            onPress={() => onPick(color)}
            style={styles.colorButton}
          >
            {(pressed) => (
              <View
                style={[
                  styles.swatch,
                  { backgroundColor: mealColorFill[color], borderColor: on ? colors.ink : colors.card },
                ]}
              >
                {pressed && <View style={styles.swatchShade} />}
                {on && <CheckIcon size={16} color={colors.ink} />}
              </View>
            )}
          </Tap>
        );
      })}
    </View>
  );
}

function ItemRow(props: { item: Item; canEdit: boolean; onToggle: () => void; onRemove: () => void }) {
  const { item, canEdit, onToggle, onRemove } = props;
  return (
    <View style={styles.row}>
      <Tap
        accessibilityRole="checkbox"
        accessibilityLabel={item.text}
        accessibilityState={{ checked: item.done, disabled: !canEdit }}
        disabled={!canEdit}
        onPress={onToggle}
        shade={false}
        style={styles.check}
      >
        {(pressed) => (
          <>
            <View style={[styles.box, item.done && styles.boxDone]}>
              {pressed && <View style={styles.boxShade} />}
              {item.done && <CheckIcon size={18} color={colors.onDark} />}
            </View>
            <Text style={[styles.itemText, item.done && styles.itemDone]}>{item.text}</Text>
          </>
        )}
      </Tap>
      {canEdit && (
        <Tap
          accessibilityRole="button"
          accessibilityLabel={t('removeItem', { text: item.text })}
          onPress={onRemove}
          style={styles.remove}
        >
          <CloseIcon size={20} color={colors.inkSoft} />
        </Tap>
      )}
    </View>
  );
}

const shade = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: press.shade } as const;

const styles = StyleSheet.create({
  page: { ...StyleSheet.absoluteFill, zIndex: 20, elevation: 20 },
  top: { paddingBottom: 22 },
  cloth: { position: 'absolute', left: 0, right: 0, height: 72 },
  clothLine: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: '#96B1AC' },
  topRow: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: {
    height: 44,
    marginLeft: 14,
    paddingRight: 8,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  backText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink },
  colors: { flexDirection: 'row', marginRight: 14 },
  colorButton: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  swatchShade: { ...shade, borderRadius: 15 },
  titleCard: {
    marginTop: 16,
    marginLeft: 24,
    minHeight: 98,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 30,
    backgroundColor: colors.card,
    shadowColor: '#0A1C16',
    shadowOpacity: 0.2,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  ringColor: { flexGrow: 1, borderWidth: 2, borderRadius: 25 },
  ringLine: {
    flexGrow: 1,
    margin: 7,
    paddingHorizontal: 22,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: fonts.bodyBold, fontSize: 22, lineHeight: 27, color: colors.ink, textAlign: 'center' },
  nameInput: { alignSelf: 'stretch', minHeight: 44, paddingVertical: 0 },
  badge: {
    position: 'absolute',
    left: -10,
    top: -10,
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0A1C16',
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  chooserBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10, 28, 22, 0.12)' },
  chooser: {
    position: 'absolute',
    left: 15,
    width: 46,
    borderWidth: 2,
    borderRadius: 23,
    backgroundColor: colors.card,
    shadowColor: '#0A1C16',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  chooserItem: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  chooserOther: { height: 46 },
  chooserLine: { height: 1, marginHorizontal: 9, backgroundColor: colors.line },
  list: { flex: 1 },
  listContent: { paddingTop: 8, paddingHorizontal: 20, paddingBottom: 20 },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#D9E5E2',
  },
  check: { flex: 1, minWidth: 0, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 14 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.inkSoft,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  boxDone: { backgroundColor: colors.inkSoft },
  boxShade: { ...shade },
  itemText: { flexShrink: 1, fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink },
  itemDone: { textDecorationLine: 'line-through', color: colors.inkSoft },
  remove: { width: 44, height: 44, marginRight: -10, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  empty: { marginVertical: 16, fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.inkSoft },
  delete: { height: 48, marginTop: 16, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  deleteText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: '#A3261B' },
  entryBar: {
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: '#D9E5E2',
    flexDirection: 'row',
    gap: 8,
  },
  entry: {
    flex: 1,
    minWidth: 0,
    height: 52,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: colors.outline,
    borderRadius: 26,
    backgroundColor: colors.card,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
  },
  addButton: {
    height: 52,
    paddingHorizontal: 22,
    borderRadius: 26,
    backgroundColor: colors.inkSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onDark },
});
