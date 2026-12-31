import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { EdgeSwipeBack } from './gestures';

// A touch event as the responder system sends it, for one finger that has moved from one x to another.
const touch = (fromX: number, toX: number, time: number) => ({
  nativeEvent: { touches: [{}] },
  touchHistory: {
    numberActiveTouches: 1,
    indexOfSingleActiveTouch: 0,
    mostRecentTimeStamp: time,
    touchBank: [
      {
        touchActive: true,
        startPageX: fromX,
        startPageY: 0,
        startTimeStamp: 1,
        previousPageX: fromX,
        previousPageY: 0,
        previousTimeStamp: 1,
        currentPageX: toX,
        currentPageY: 0,
        currentTimeStamp: time,
      },
    ],
  },
});

// Whether the page takes over a drag, asked the way React Native asks it.
const takesDrag = async (fromX: number, toX: number) => {
  await render(
    <EdgeSwipeBack onBack={jest.fn()}>
      <Text>Page</Text>
    </EdgeSwipeBack>,
  );
  const page = screen.getByText('Page').parent!.props;
  page.onStartShouldSetResponderCapture(touch(fromX, fromX, 1));
  return page.onMoveShouldSetResponderCapture(touch(fromX, toX, 2));
};

describe('EdgeSwipeBack', () => {
  it('takes a drag to the right that starts at the left edge', async () => {
    expect(await takesDrag(10, 40)).toBe(true);
  });

  it('leaves a drag that starts further in, such as on a slider', async () => {
    expect(await takesDrag(120, 150)).toBe(false);
  });

  it('leaves a drag to the left', async () => {
    expect(await takesDrag(25, 5)).toBe(false);
  });
});
