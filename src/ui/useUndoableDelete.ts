import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { TextKey } from './i18n';

export const UNDO_MS = 6000;

type Pending = { key: string; text: TextKey; commit: () => void };

// Deleting a plan, a list or an item hides it at once and offers Undo for a few seconds; the delete
// is written only after that. So Undo puts back exactly what was there (items, ticks, order) and the
// data layer needs no way to bring a deleted document back.
// One at a time: a new delete, or the app going to the background, saves the waiting one first.
// If the app is killed in those seconds, the delete is lost and the thing is still there: harmless.
export function useUndoableDelete() {
  const [pending, setPending] = useState<Pending | null>(null);
  const current = useRef<Pending | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finish = useCallback((save: boolean) => {
    const p = current.current;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    current.current = null;
    if (!p) return;
    setPending(null);
    if (save) p.commit();
  }, []);

  const flush = useCallback(() => finish(true), [finish]);
  const undo = useCallback(() => finish(false), [finish]);

  // key names what to hide until then, such as `meal:<id>`; commit writes the delete.
  const remove = useCallback(
    (key: string, text: TextKey, commit: () => void) => {
      finish(true);
      const p = { key, text, commit };
      current.current = p;
      setPending(p);
      timer.current = setTimeout(() => finish(true), UNDO_MS);
    },
    [finish],
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state !== 'active' && finish(true));
    return () => {
      sub.remove();
      finish(true); // signing out or changing calendars still saves it, to the calendar it came from
    };
  }, [finish]);

  return { hidden: pending?.key ?? null, text: pending?.text ?? null, remove, undo, flush };
}
