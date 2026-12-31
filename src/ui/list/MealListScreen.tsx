import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MealColor, MealType, type Meal } from '../../model/mealPlan';
import { Paws } from '../components/Paws';
import { Tap } from '../components/Tap';
import { t, type TextKey } from '../i18n';
import { CheckIcon, MealTypeIcon } from '../icons';
import { fillOf, typeLabel, useMealTitle, type Person } from '../people';
import { colors, fonts, mealTypeLook, press } from '../theme';
import { BackButton, badgeStyle, ListPage, NameInput, Title, TitleCard, titleCardTop } from './parts';

const TYPES = [MealType.Cook, MealType.EatOut, MealType.Leftovers, MealType.NotSure];

const COLORS: { color: MealColor; label: TextKey }[] = [
  { color: MealColor.Color1, label: 'colorDefault' },
  { color: MealColor.Color2, label: 'colorBlue' },
  { color: MealColor.Color3, label: 'colorMint' },
  { color: MealColor.Color4, label: 'colorPeach' },
  { color: MealColor.Color5, label: 'colorLilac' },
];

type MealListScreenProps = {
  toast?: React.ReactNode; // Undo after removing an item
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
};

export function MealListScreen(props: MealListScreenProps) {
  const { meal, owner, mine, canEdit, backLabel, onBack, onType } = props;
  const insets = useSafeAreaInsets();
  const [choosingType, setChoosingType] = useState(false);
  const cardTop = titleCardTop(insets.top);
  const mealTitle = useMealTitle();

  // Android's back button closes the type chooser first, then goes back to the day.
  const hardwareBack = useCallback(() => (choosingType ? setChoosingType(false) : onBack()), [choosingType, onBack]);

  const header = (
    <>
      {/* The meal's colour fills only the part above the table cloth; the list below stays white. */}
      <View style={[styles.colorTop, { height: cardTop + 13, backgroundColor: fillOf(owner, meal.backgroundColor) }]} />
      {/* The table cloth band behind the title card. */}
      <View style={[styles.cloth, { backgroundColor: colors.selected, top: cardTop + 13 }]}>
        <View style={[styles.clothLine, { backgroundColor: colors.clothLine, top: 7 }]} />
        <View style={[styles.clothLine, { backgroundColor: colors.clothLine, top: 63 }]} />
      </View>
      <View style={styles.topRow}>
        <BackButton label={backLabel} onPress={onBack} />
        {mine && canEdit && <ColorPicker owner={owner} value={meal.backgroundColor} onPick={props.onColor} />}
      </View>
      <TitleCard
        owner={owner}
        mine={mine}
        badge={
          <TypeBadge
            meal={meal}
            owner={owner}
            canEdit={canEdit}
            open={choosingType}
            onPress={() => setChoosingType((v) => !v)}
          />
        }
      >
        {canEdit ? (
          <NameInput
            name={meal.name}
            label={t('mealName')}
            // With type names on, an empty name shows the type as its hint; the name itself stays empty.
            placeholder={mealTitle({ name: '', type: meal.type }) || t('mealNamePlaceholder')}
            onRename={props.onRename}
          />
        ) : (
          <Title text={mealTitle(meal)} />
        )}
      </TitleCard>
      {!mine && <Paws top={cardTop + 13} width={58} color={owner.dot} />}
    </>
  );

  return (
    <ListPage
      background={colors.card}
      label={[owner.name, mealTitle(meal)].filter(Boolean).join(', ')}
      header={header}
      items={meal.items}
      canEdit={canEdit}
      emptyText={t('noSteps')}
      addText={t('addStep')}
      onAdd={props.onAdd}
      onToggle={props.onToggle}
      onRemove={props.onRemove}
      toast={props.toast}
      onBack={props.onBack}
      onHardwareBack={hardwareBack}
    >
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
    </ListPage>
  );
}

function TypeBadge(props: { meal: Meal; owner: Person; canEdit: boolean; open: boolean; onPress: () => void }) {
  const { meal, owner, canEdit, open, onPress } = props;
  const icon = <MealTypeIcon type={meal.type} size={26} color={mealTypeLook[meal.type].line} strokeWidth={2} />;
  if (!canEdit) {
    return (
      <View style={badgeStyle(owner)} accessible={false}>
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
      style={badgeStyle(owner)}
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
          <View style={styles.chooserIcon}>
            <MealTypeIcon type={current} size={24} color={mealTypeLook[current].line} strokeWidth={2} />
          </View>
          <Text style={[styles.chooserText, styles.chooserCurrent]}>{typeLabel(current)}</Text>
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
            <View style={styles.chooserIcon}>
              <MealTypeIcon type={type} size={24} color={mealTypeLook[type].line} strokeWidth={2} />
            </View>
            <Text style={styles.chooserText}>{typeLabel(type)}</Text>
          </Tap>
        ))}
      </View>
    </>
  );
}

// The day's colour: on the plan page, and from the date in the day pop-up.
// owner: whose list backgrounds the choices show; only your own meal's colour can change.
export function ColorPicker(props: {
  owner: Pick<Person, 'listColors'>;
  value: MealColor;
  onPick: (color: MealColor) => void;
  style?: object;
}) {
  const { value, onPick } = props;
  return (
    <View style={[styles.colors, props.style]} accessibilityLabel={t('backgroundColor')}>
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
                  { backgroundColor: fillOf(props.owner, color), borderColor: on ? colors.ink : colors.card },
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

const styles = StyleSheet.create({
  colorTop: { position: 'absolute', top: 0, left: 0, right: 0 },
  cloth: { position: 'absolute', left: 0, right: 0, height: 72, backgroundColor: colors.selected },
  clothLine: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: colors.clothLine },
  topRow: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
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
  swatchShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: press.shade,
    borderRadius: 15,
  },
  chooserBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrimLight },
  chooser: {
    position: 'absolute',
    left: 15,
    borderWidth: 2,
    borderRadius: 23,
    backgroundColor: colors.card,
    shadowColor: colors.shadowRaised,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  // The pill stretches out to the right, so each type has its name beside its icon.
  chooserItem: { height: 42, paddingRight: 18, borderRadius: 21, flexDirection: 'row', alignItems: 'center' },
  chooserIcon: { width: 42, alignItems: 'center' },
  chooserText: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.ink },
  chooserCurrent: { fontFamily: fonts.bodyBold },
  chooserOther: { height: 46 },
  chooserLine: { height: 1, marginHorizontal: 9, backgroundColor: colors.line },
});
