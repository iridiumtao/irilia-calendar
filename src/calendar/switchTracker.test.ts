import { createSwitchTracker } from './switchTracker';

describe('switch tracker', () => {
  it('is active until the switch settles, either way, and tells listeners', async () => {
    const tracker = createSwitchTracker();
    const settled = jest.fn();
    tracker.onSettled(settled);

    const ok = tracker.track(Promise.resolve('done'));
    expect(tracker.active()).toBe(true);
    await expect(ok).resolves.toBe('done');
    expect(tracker.active()).toBe(false);

    await expect(tracker.track(Promise.reject(new Error('refused')))).rejects.toThrow('refused');
    expect(tracker.active()).toBe(false);
    expect(settled).toHaveBeenCalledTimes(2);
  });
});
