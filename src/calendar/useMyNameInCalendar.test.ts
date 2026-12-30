import { renderHook } from '@testing-library/react-native';

import { DEFAULT_MEMBER_NAME } from './myCalendar';
import { useMyNameInCalendar } from './useMyNameInCalendar';

type Props = { stored: string | undefined; accountName: string | null };

const setup = async (initialProps: Props, rename = jest.fn(() => Promise.resolve())) => {
  const view = await renderHook((p: Props) => useMyNameInCalendar(p.stored, p.accountName, rename), { initialProps });
  return { rename, ...view };
};

describe('useMyNameInCalendar', () => {
  it('fills in the name once a guest has created an account', async () => {
    const { rename, rerender } = await setup({ stored: DEFAULT_MEMBER_NAME, accountName: null });
    expect(rename).not.toHaveBeenCalled();
    await rerender({ stored: DEFAULT_MEMBER_NAME, accountName: 'Mia' });
    expect(rename).toHaveBeenCalledWith('Mia');
  });

  it('leaves a real name alone, and waits for the calendar', async () => {
    const { rename, rerender } = await setup({ stored: undefined, accountName: 'Mia' });
    await rerender({ stored: 'Mimi', accountName: 'Mia' });
    expect(rename).not.toHaveBeenCalled();
  });

  it('tries once, so a refused write does not loop', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const refused = jest.fn(() => Promise.reject(new Error('denied')));
    const { rerender } = await setup({ stored: DEFAULT_MEMBER_NAME, accountName: 'Mia' }, refused);
    await rerender({ stored: 'Mia', accountName: 'Mia' }); // the local write
    await rerender({ stored: DEFAULT_MEMBER_NAME, accountName: 'Mia' }); // rolled back
    expect(refused).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
