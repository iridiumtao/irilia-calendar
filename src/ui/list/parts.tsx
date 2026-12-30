import { useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Item } from '../../model/mealPlan';
import { EdgeSwipeBack } from '../components/gestures';
import { Tap } from '../components/Tap';
import { t } from '../i18n';
import { CheckIcon, ChevronIcon, CloseIcon } from '../icons';
import type { Person } from '../people';
import { cjkText, colors, fonts, press } from '../theme';

// The parts a meal's list and a shopping trip's list share: the page, its checklist and add bar,
// the back button, the title card and its name box.

// Wait this long after the last keystroke before saving a name, so typing is not a write per letter.
const NAME_SAVE_DELAY = 600;

type ListPageProps = {
  background: string;
  label: string; // what screen readers call the page
  header: React.ReactNode;
  items: Record<string, Item>;
  canEdit: boolean;
  emptyText: string;
  addText: string;
  // A delete button at the end of the list; left out where deleting is a swipe instead.
  deleteText?: string;
  onAdd: (text: string) => void;
  onToggle: (itemId: string, done: boolean) => void;
  onRemove: (itemId: string) => void;
  onDelete?: () => void;
  // The back button, and on iOS a swipe from the left edge.
  onBack: () => void;
  // Android's back button: closes whatever is open on the page first, else goes back.
  onHardwareBack: () => void;
  children?: React.ReactNode; // layers over the page, such as a chooser
};

export function ListPage(props: ListPageProps) {
  const { background, label, header, items, canEdit, emptyText, addText, deleteText, onHardwareBack } = props;
  const insets = useSafeAreaInsets();
  const [entry, setEntry] = useState('');
  const rows = sortedItems(items);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onHardwareBack();
      return true;
    });
    return () => sub.remove();
  }, [onHardwareBack]);

  const add = () => {
    const text = entry.trim();
    if (!text) return;
    props.onAdd(text);
    setEntry('');
  };

  return (
    <EdgeSwipeBack style={[styles.page, { backgroundColor: background }]} onBack={props.onBack}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding" accessibilityLabel={label}>
        <View style={[styles.top, { paddingTop: insets.top }]}>{header}</View>

        <ScrollView style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
          {rows.map(([id, item]) => (
            <ItemRow
              key={id}
              item={item}
              canEdit={canEdit}
              onToggle={() => props.onToggle(id, !item.done)}
              onRemove={() => props.onRemove(id)}
            />
          ))}
          {rows.length === 0 && <Text style={styles.empty}>{emptyText}</Text>}
          {canEdit && deleteText && props.onDelete && (
            <Tap accessibilityRole="button" onPress={props.onDelete} style={styles.delete}>
              <Text style={styles.deleteText}>{deleteText}</Text>
            </Tap>
          )}
        </ScrollView>

        {canEdit && (
          <View style={[styles.entryBar, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
            <TextInput
              accessibilityLabel={addText}
              placeholder={addText}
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
        {props.children}
      </KeyboardAvoidingView>
    </EdgeSwipeBack>
  );
}

// Where the title card's top edge sits on the page, below the back button row.
export const titleCardTop = (insetTop: number) => insetTop + 60;

export function BackButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={t('backTo', { date: label })}
      onPress={onPress}
      style={styles.back}
    >
      <ChevronIcon direction="left" size={22} color={colors.ink} />
      <Text style={styles.backText}>{label}</Text>
    </Tap>
  );
}

// The design's double ring in the owner's colour, with a badge on its top-left corner.
export function TitleCard(props: { owner: Person; mine: boolean; badge: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={[styles.titleCard, { marginRight: props.mine ? 24 : 44 }]}>
      <View style={[styles.ringColor, { borderColor: props.owner.dot }]}>
        <View style={styles.ringLine}>{props.children}</View>
      </View>
      {props.badge}
    </View>
  );
}

export function Title({ text }: { text: string }) {
  return (
    <Text accessibilityRole="header" numberOfLines={2} style={[styles.name, cjkText(text)]}>
      {text}
    </Text>
  );
}

export const badgeStyle = (owner: Person) => [styles.badge, { borderColor: owner.dot }];

// Keeps what you type and saves it after a short pause, and once more when you leave the page.
export function NameInput(props: {
  name: string;
  label: string;
  placeholder: string;
  onRename: (name: string) => void;
}) {
  const { name, label, placeholder, onRename } = props;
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
      accessibilityLabel={label}
      placeholder={placeholder}
      placeholderTextColor={colors.inkMuted}
      value={text}
      onChangeText={setText}
      onFocus={() => (focused.current = true)}
      onBlur={() => (focused.current = false)}
      returnKeyType="done"
      style={[styles.name, styles.nameInput, cjkText(text)]}
    />
  );
}

// Items in the order they were added. addedAt is the adding phone's clock, only for ordering.
function sortedItems(items: Record<string, Item>): [string, Item][] {
  const millis = (item: Item) => item.addedAt?.toMillis?.() ?? 0;
  return Object.entries(items).sort(([, a], [, b]) => millis(a) - millis(b));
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
              {pressed && <View style={styles.shade} />}
              {item.done && <CheckIcon size={18} color={colors.onDark} />}
            </View>
            <Text style={[styles.itemText, item.done && styles.itemDone, cjkText(item.text)]}>{item.text}</Text>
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

const styles = StyleSheet.create({
  page: { ...StyleSheet.absoluteFill, zIndex: 20, elevation: 20 },
  fill: { flex: 1 },
  top: { paddingBottom: 22 },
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
  titleCard: {
    marginTop: 16,
    marginLeft: 24,
    minHeight: 98,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 30,
    backgroundColor: colors.card,
    shadowColor: colors.shadowRaised,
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
    paddingVertical: 4,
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
    shadowColor: colors.shadowRaised,
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  list: { flex: 1 },
  listContent: { paddingTop: 8, paddingHorizontal: 20, paddingBottom: 20 },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  check: { flex: 1, minWidth: 0, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 14 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  boxDone: { backgroundColor: colors.primary },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: press.shade },
  itemText: { flexShrink: 1, fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink },
  itemDone: { textDecorationLine: 'line-through', color: colors.inkSoft },
  remove: { width: 44, height: 44, marginRight: -10, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  empty: { marginVertical: 16, fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.inkSoft },
  delete: { height: 48, marginTop: 16, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  deleteText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.dangerText },
  entryBar: {
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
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
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onDark },
});
