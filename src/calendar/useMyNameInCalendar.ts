import { useEffect, useRef } from 'react';

import { DEFAULT_MEMBER_NAME } from './myCalendar';

// A guest's calendar is created before they have a name, so it stores the default one. Once their
// account has a name, this writes it to the calendar, or the people they invite would see the default
// (ADR-0011). A name that was really chosen is never replaced. Tried once per name while the app is
// open, so a refused write does not loop; it is tried again the next time the calendar opens.
export function useMyNameInCalendar(
  stored: string | undefined, // undefined while the calendar is loading
  accountName: string | null,
  rename: (name: string) => Promise<void>,
): void {
  const tried = useRef<string | null>(null);
  useEffect(() => {
    if (stored !== DEFAULT_MEMBER_NAME || !accountName || accountName === stored) return;
    if (tried.current === accountName) return;
    tried.current = accountName;
    rename(accountName).catch((error: unknown) => console.warn('Saving my name in the calendar failed', error));
  }, [stored, accountName, rename]);
}
