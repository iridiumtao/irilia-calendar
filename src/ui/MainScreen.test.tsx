import { fireEvent, render, screen } from '@testing-library/react-native';
import { setDoc } from '@react-native-firebase/firestore';

import { useCalendar } from '../calendar/useCalendar';
import { DEFAULT_LOOK } from '../model/appearanceDefaults';
import { MealColor, MealIcon, MealType, Role, MemberPicture } from '../model/mealPlan';
import { setLanguageForTests } from './i18n';
import { MainScreen } from './MainScreen';
import { useLook } from './settings/useLook';

jest.mock('@react-native-firebase/firestore', () => ({
  doc: (_db: unknown, ...segments: string[]) => segments.join('/'),
  serverTimestamp: () => 'server time',
  setDoc: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../auth/firebaseAuthService', () => ({}));
jest.mock('../calendar/useCalendar');
jest.mock('../firebase', () => ({ firestore: {} }));
jest.mock('./members/usePendingInvite', () => ({ usePendingInvite: () => null }));
jest.mock('./invites/useSwitchInvites', () => ({ useSwitchInvites: () => ({ invites: [], accept: jest.fn() }) }));
jest.mock('./settings/useLook');
jest.mock('./useListing', () => ({ useListing: () => ({ docs: [] }) }));

const user = { uid: 'mia', email: 'mia@example.test', displayName: 'Mia', emailVerified: true, isGuest: false };
const before = {
  ...DEFAULT_LOOK,
  types: {
    ...DEFAULT_LOOK.types,
    [MealType.Cook]: { icon: MealIcon.Pizza, color: '#123ABC' },
    [MealType.EatOut]: { icon: MealIcon.ChefHat, color: '#2A7D4E', name: 'Takeout' },
  },
  listColors: { ...DEFAULT_LOOK.listColors, [MealColor.Color2]: '#FBE7A1' },
};
const saved = { background: '#FBE7A1', members: { mia: '#123ABC' } };

function setRole(role: Role) {
  jest.mocked(useCalendar).mockReturnValue({
    status: 'ready',
    calendar: {
      ownerUid: 'leo',
      fromServer: true,
      myRole: role,
      members: [
        { uid: 'leo', role: Role.Owner, name: 'Leo', joinedAt: 1, picture: MemberPicture.Letter, listColors: {} },
        { uid: 'mia', role, name: 'Mia', joinedAt: 2, picture: MemberPicture.Letter, listColors: {} },
      ],
    },
  });
}

const setup = async (role: Role) => {
  setRole(role);
  const clearThemeColors = jest.fn().mockResolvedValue(undefined);
  const restoreThemeColors = jest.fn().mockResolvedValue(undefined);
  jest.mocked(useLook).mockReturnValue({
    look: before,
    background: saved.background,
    memberColor: () => saved.members.mia,
    saved,
    setBackground: jest.fn(),
    setMemberColor: jest.fn(),
    clearThemeColors,
    restoreThemeColors,
    showTypeNames: false,
    setShowTypeNames: jest.fn(),
  });

  const mainScreen = { user, calendarId: 'family', onSignOut: jest.fn(), onCreateAccount: jest.fn() };
  const { rerender } = await render(<MainScreen {...mainScreen} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Sharing: Mia, Leo' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));

  return { mainScreen, rerender, clearThemeColors, restoreThemeColors };
};

describe('Resetting the look from Settings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setLanguageForTests('en');
  });

  it('restores the complete shared look in one write for an editor', async () => {
    const { clearThemeColors, restoreThemeColors } = await setup(Role.Editor);
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the original look' }));
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(setDoc).toHaveBeenLastCalledWith('calendars/family/settings/look', {
      ...DEFAULT_LOOK,
      updatedBy: 'mia',
      updatedAt: 'server time',
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));

    expect(setDoc).toHaveBeenCalledTimes(2);
    expect(setDoc).toHaveBeenLastCalledWith('calendars/family/settings/look', {
      ...before,
      updatedBy: 'mia',
      updatedAt: 'server time',
    });
    expect(clearThemeColors).toHaveBeenCalledTimes(1);
    expect(restoreThemeColors).toHaveBeenCalledWith(saved);
  });

  it('only resets and restores your own colors for a viewer', async () => {
    const { clearThemeColors, restoreThemeColors } = await setup(Role.Viewer);
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the original look' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));

    expect(setDoc).not.toHaveBeenCalled();
    expect(clearThemeColors).toHaveBeenCalledTimes(1);
    expect(restoreThemeColors).toHaveBeenCalledWith(saved);
  });

  it('only restores your own colors if the editor becomes a viewer before Undo', async () => {
    const { mainScreen, rerender, restoreThemeColors } = await setup(Role.Editor);
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the original look' }));
    setRole(Role.Viewer);
    await rerender(<MainScreen {...mainScreen} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));

    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(restoreThemeColors).toHaveBeenCalledWith(saved);
  });
});
