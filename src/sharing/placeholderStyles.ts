// TEMPORARY PLACEHOLDER UI (src/sharing): delete with the rest of this folder. See README.md.
import { StyleSheet } from 'react-native';

import { EmailNotVerifiedError } from '../calendar/myCalendar';
import { Role } from '../model/mealPlan';

export const roleLabel = (role: Role) => (role === Role.Viewer ? '只能查看' : '可以編輯');

// The real UI should keep these situations apart: the user can fix the first one themselves.
export function sharingErrorMessage(error: unknown, otherwise: string): string {
  if (error instanceof EmailNotVerifiedError) {
    return '請先到信箱點註冊時寄給你的驗證連結，完成後再按一次。';
  }
  return otherwise;
}

export const placeholderStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 24 },
  title: { fontSize: 24, fontWeight: '600', color: '#111' },
  line: { fontSize: 15, color: '#444' },
  error: { fontSize: 14, color: '#c62828' },
  card: { borderWidth: 1, borderColor: '#ccc', borderRadius: 10, padding: 14, gap: 10 },
  primary: {
    backgroundColor: '#111',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  dimmed: { opacity: 0.6 },
  link: { color: '#1565c0', fontSize: 15, textAlign: 'center', paddingVertical: 8 },
});
