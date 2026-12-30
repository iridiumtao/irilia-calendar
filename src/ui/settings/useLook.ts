import { useCallback, useEffect, useMemo, useState } from 'react';

import type { CalendarContext } from '../../data/context';
import { DEFAULT_LOOK, listenLook, type Look } from '../../data/look';
import {
  DEFAULT_PERSONAL_SETTINGS,
  listenPersonalSettings,
  replaceThemeColors,
  setBackground,
  setMemberColor,
  setShowTypeNames,
  type PersonalSettings,
} from '../../data/personalSettings';
import { resolveThemeColors, type ThemeColors } from '../../data/themeColors';
import type { MemberEntry } from '../../calendar/calendarInfo';
import type { HexColor } from '../../model/mealPlan';

const NO_COLORS = DEFAULT_PERSONAL_SETTINGS.theme;

// The look you see: the calendar's shared meal icons, meal colours and list colours, plus your own
// settings (background, member colours, type names), which follow your account. The setters return
// the write, which settles when the server answers.
export function useLook(ctx: CalendarContext, members: MemberEntry[]) {
  const [look, setLook] = useState<Look>(DEFAULT_LOOK);
  useEffect(
    () =>
      listenLook(
        ctx,
        (listing) => setLook(listing.look),
        () => {},
      ),
    [ctx],
  );

  const [personal, setPersonal] = useState<PersonalSettings>(DEFAULT_PERSONAL_SETTINGS);
  useEffect(() => listenPersonalSettings(ctx, setPersonal, () => {}), [ctx]);
  // Shown before the listener reports it, or the switch would jump back for a moment. If the server
  // refuses the write, the listener reports the old value again.
  const showTheme = (change: (theme: ThemeColors) => ThemeColors) =>
    setPersonal((now) => ({ ...now, theme: change(now.theme) }));
  const replaceTheme = (theme: ThemeColors) => {
    showTheme(() => theme);
    return replaceThemeColors(ctx, theme);
  };

  const saved = personal.theme;
  const theme = useMemo(() => resolveThemeColors(saved, members, ctx.uid), [saved, members, ctx.uid]);
  const memberColor = useCallback((uid: string): HexColor | undefined => theme.members[uid], [theme]);
  return {
    look,
    background: theme.background,
    memberColor,
    saved,
    setBackground: (background: HexColor) => {
      showTheme((now) => ({ ...now, background }));
      return setBackground(ctx, background);
    },
    setMemberColor: (uid: string, color: HexColor) => {
      showTheme((now) => ({ ...now, members: { ...now.members, [uid]: color } }));
      return setMemberColor(ctx, uid, color);
    },
    clearThemeColors: () => replaceTheme(NO_COLORS),
    restoreThemeColors: replaceTheme,
    showTypeNames: personal.showTypeNames,
    setShowTypeNames: (showTypeNames: boolean) => {
      setPersonal((now) => ({ ...now, showTypeNames }));
      return setShowTypeNames(ctx, showTypeNames);
    },
  };
}

export type LookState = ReturnType<typeof useLook>;
