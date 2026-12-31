import { Role, MemberPicture } from '../model/mealPlan';
import type { MemberEntry } from '../calendar/calendarInfo';
import {
  DEFAULT_BACKGROUND,
  DEFAULT_MEMBER_COLORS,
  DEFAULT_MY_COLOR,
  resolveThemeColors,
} from './themeColors';

const member = (uid: string, joinedAt: number | null): MemberEntry => ({ uid, role: Role.Editor, name: uid, joinedAt, picture: MemberPicture.Letter, listColors: {} });

describe('resolveThemeColors', () => {
  const none = { background: null, members: {} };

  it('gives defaults: background, my color, then others by when they joined', () => {
    const colors = resolveThemeColors(none, [member('c', 3000), member('me', 1000), member('b', 2000)], 'me');
    expect(colors.background).toBe(DEFAULT_BACKGROUND);
    expect(colors.members).toEqual({ me: DEFAULT_MY_COLOR, b: DEFAULT_MEMBER_COLORS[0], c: DEFAULT_MEMBER_COLORS[1] });
  });

  it('uses saved colors over the defaults and ignores ones that are not colors', () => {
    const colors = resolveThemeColors(
      { background: '#FFF7EC', members: { b: '#F2C230', me: 'green' } },
      [member('me', 1000), member('b', 2000)],
      'me',
    );
    expect(colors).toEqual({ background: '#FFF7EC', members: { me: DEFAULT_MY_COLOR, b: '#F2C230' } });
  });
});
