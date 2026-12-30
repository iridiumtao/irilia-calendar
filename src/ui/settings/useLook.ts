import { useCallback, useEffect, useMemo, useState } from 'react';

import type { CalendarContext } from '../../data/context';
import { DEFAULT_LOOK, listenLook, type Look } from '../../data/look';
import { resolveThemeColors, themeColorsFile, type ThemeColors } from '../../data/themeColors';
import type { MemberEntry } from '../../calendar/calendarInfo';
import type { HexColor } from '../../model/mealPlan';
import { phonePrefsFile, type PhonePrefs } from './phonePrefs';

// The look you see: the calendar's shared meal icons, meal colours and list colours, plus the
// background and member colours kept on this phone. Changes show at once; the shared ones also
// reach everyone else in the calendar.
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

  const file = useMemo(() => themeColorsFile({ appName: ctx.db.app.name, uid: ctx.uid }), [ctx]);
  const [saved, setSaved] = useState<ThemeColors>(() => file.read());
  useEffect(() => setSaved(file.read()), [file]);
  const save = (next: ThemeColors) => {
    setSaved(next);
    file.save(next);
  };

  const prefsFile = useMemo(() => phonePrefsFile({ appName: ctx.db.app.name, uid: ctx.uid }), [ctx]);
  const [prefs, setPrefs] = useState<PhonePrefs>(() => prefsFile.read());
  useEffect(() => setPrefs(prefsFile.read()), [prefsFile]);

  const theme = useMemo(() => resolveThemeColors(saved, members, ctx.uid), [saved, members, ctx.uid]);
  const memberColor = useCallback((uid: string): HexColor | undefined => theme.members[uid], [theme]);
  return {
    look,
    background: theme.background,
    memberColor,
    saved,
    setBackground: (background: HexColor | null) => save({ ...saved, background }),
    setMemberColor: (uid: string, color: HexColor) => save({ ...saved, members: { ...saved.members, [uid]: color } }),
    clearPhoneColors: () => save({ background: null, members: {} }),
    restorePhoneColors: (colors: ThemeColors) => save(colors),
    showTypeNames: prefs.showTypeNames,
    setShowTypeNames: (showTypeNames: boolean) => {
      const next = { ...prefs, showTypeNames };
      setPrefs(next);
      prefsFile.save(next);
    },
  };
}

export type LookState = ReturnType<typeof useLook>;
