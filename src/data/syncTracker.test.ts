import { createSyncTracker, SAVE_INTERVAL_MS } from './syncTracker';

describe('createSyncTracker', () => {
  const start = new Date('2027-01-12T08:00:00.000Z').getTime();
  const online = { fromCache: false, hasPendingWrites: false };
  const offline = { fromCache: true, hasPendingWrites: false };
  const pending = { fromCache: false, hasPendingWrites: true };

  const setup = (stored: Date | null = null) => {
    let clock = start;
    const saved: Date[] = [];
    const tracker = createSyncTracker({
      read: () => stored,
      save: (date) => void saved.push(date),
      now: () => clock,
    });
    return { tracker, saved, tick: (ms: number) => void (clock += ms), at: () => new Date(clock) };
  };

  it('starts from the stored time, not up to date', () => {
    const stored = new Date(start - 3600_000);
    const { tracker, saved } = setup(stored);
    expect(tracker.state()).toEqual({ upToDate: false, lastSyncedAt: stored });
    expect(tracker.update(offline)).toEqual({ upToDate: false, lastSyncedAt: stored });
    expect(saved).toEqual([]);
  });

  it('starts from null when it never synced', () => {
    expect(setup().tracker.update(offline)).toEqual({ upToDate: false, lastSyncedAt: null });
  });

  it('saves at once on the first up-to-date snapshot', () => {
    const { tracker, saved, at } = setup();
    expect(tracker.update(online)).toEqual({ upToDate: true, lastSyncedAt: at() });
    expect(saved).toEqual([at()]);
  });

  it('keeps the time current while up to date but saves at most once a minute', () => {
    const { tracker, saved, tick, at } = setup();
    tracker.update(online);
    const first = at();
    tick(SAVE_INTERVAL_MS - 1);
    expect(tracker.update(online)).toEqual({ upToDate: true, lastSyncedAt: at() });
    expect(saved).toEqual([first]);
    tick(1);
    tracker.update(online);
    expect(saved).toEqual([first, at()]);
  });

  it('saves at once when going offline ends an up-to-date stretch', () => {
    const { tracker, saved, tick, at } = setup();
    tracker.update(online);
    tick(10_000);
    expect(tracker.update(offline)).toEqual({ upToDate: false, lastSyncedAt: at() });
    expect(saved).toHaveLength(2);
    expect(saved[1]).toEqual(at());
    // Later offline snapshots keep the time of the last sync.
    const synced = at();
    tick(10_000);
    expect(tracker.update(offline)).toEqual({ upToDate: false, lastSyncedAt: synced });
    expect(saved).toHaveLength(2);
  });

  it('a write not yet confirmed also ends an up-to-date stretch', () => {
    const { tracker, saved, tick, at } = setup();
    tracker.update(online);
    tick(5_000);
    expect(tracker.update(pending)).toEqual({ upToDate: false, lastSyncedAt: at() });
    expect(saved).toHaveLength(2);
    tick(1_000);
    expect(tracker.update(online)).toEqual({ upToDate: true, lastSyncedAt: at() });
  });

  it('a save failure is reported and the time is still kept for this run', () => {
    const failure = new Error('disk full');
    const reportError = jest.fn();
    const tracker = createSyncTracker({
      read: () => null,
      save: () => {
        throw failure;
      },
      now: () => start,
      reportError,
    });
    expect(tracker.update(online)).toEqual({ upToDate: true, lastSyncedAt: new Date(start) });
    expect(reportError).toHaveBeenCalledWith(failure);
  });

  it('a read failure is reported and counts as never synced', () => {
    const failure = new Error('io');
    const reportError = jest.fn();
    const tracker = createSyncTracker({
      read: () => {
        throw failure;
      },
      save: () => {},
      reportError,
    });
    expect(tracker.state()).toEqual({ upToDate: false, lastSyncedAt: null });
    expect(reportError).toHaveBeenCalledWith(failure);
  });
});
