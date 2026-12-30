import { moved } from './gestures';

describe('moved', () => {
  it('counts a push past the distance, either way', () => {
    expect(moved(-95, 0, 90, -1)).toBe(true);
    expect(moved(95, 0, 90, 1)).toBe(true);
    expect(moved(-60, 0, 90, -1)).toBe(false);
  });

  it('counts a quick flick the same way as the push', () => {
    expect(moved(-40, -0.8, 90, -1)).toBe(true);
  });

  it('does not count dragging out and flicking back: changing your mind', () => {
    // Pushed 72 to the left, then moved quickly back to the right before letting go.
    expect(moved(-72, 0.9, 90, 1)).toBe(false);
    expect(moved(-72, 0.9, 90, -1)).toBe(false);
  });
});
