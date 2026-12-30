// Switching to an invited calendar (switchToInvitedCalendar) shows on this phone before the server
// answers: the "calendars I belong to" list can briefly lose the open calendar and not yet hold the
// new one. watchMyCalendar must not read that as "no calendar" and create one (PR #26 review), so
// it asks here whether a switch is on its way, and looks again once it settles. No Firebase here.

export type SwitchTracker = {
  active: () => boolean;
  onSettled: (listener: () => void) => () => void;
  // Wrap the switch's promise; the result passes through unchanged.
  track: <T>(switching: Promise<T>) => Promise<T>;
};

export function createSwitchTracker(): SwitchTracker {
  let pending = 0;
  const listeners = new Set<() => void>();
  return {
    active: () => pending > 0,
    onSettled: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    track: (switching) => {
      pending += 1;
      const settle = () => {
        pending -= 1;
        listeners.forEach((listener) => listener());
      };
      return switching.then(
        (value) => {
          settle();
          return value;
        },
        (error: unknown) => {
          settle();
          throw error;
        },
      );
    },
  };
}

// One per app: the switch is started in MainScreen and watched by the calendar gate in App.tsx.
export const calendarSwitches = createSwitchTracker();
