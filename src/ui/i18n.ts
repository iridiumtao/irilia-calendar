import { getLocales } from 'expo-localization';

// UI text in English and Traditional Chinese, following the phone's language. Read once at start:
// both platforms restart the app when the system language changes.

const en = {
  appLoading: 'Loading…',
  signOut: 'Sign out',
  welcomeTitle: 'Plan your meals together',
  welcomeLine: 'See what you’re both eating, every day.',
  continueWithEmail: 'Continue with email',
  signInTitle: 'Sign in',
  signUpTitle: 'Create an account',
  name: 'Name',
  email: 'Email',
  password: 'Password',
  signInButton: 'Sign in',
  signUpButton: 'Create account',
  toSignUp: 'New here? Create an account',
  toSignIn: 'Already have an account? Sign in',
  back: 'Back',
  calendarLoadingSlow: 'Still getting your calendar. It needs the internet the first time on this phone.',
  calendarErrorTitle: 'Your calendar didn’t open',
  calendarErrorLine: 'Check your internet connection and try again.',
  tryAgain: 'Try again',
  unsyncedTitle: 'Some changes haven’t been sent yet',
  unsyncedLine:
    'If you sign out now, they will be lost. It’s safer to connect to the internet and wait for them to send first.',
  stayIn: 'Stay signed in',
  signOutAnyway: 'Sign out anyway',
  signOutFailedTitle: 'You’re still signed in',
  signOutFailedLine: 'Please try again.',
} as const;

export type TextKey = keyof typeof en;

const zhHant: Record<TextKey, string> = {
  appLoading: '載入中…',
  signOut: '登出',
  welcomeTitle: '一起安排每天吃什麼',
  welcomeLine: '每天都看得到你們兩個要吃什麼。',
  continueWithEmail: '用 Email 繼續',
  signInTitle: '登入',
  signUpTitle: '建立帳號',
  name: '名字',
  email: 'Email',
  password: '密碼',
  signInButton: '登入',
  signUpButton: '建立帳號',
  toSignUp: '還沒有帳號？建立帳號',
  toSignIn: '已經有帳號？登入',
  back: '返回',
  calendarLoadingSlow: '還在取得你的行事曆。這支手機第一次使用時需要連上網路。',
  calendarErrorTitle: '行事曆沒有打開',
  calendarErrorLine: '請確認網路連線，再試一次。',
  tryAgain: '再試一次',
  unsyncedTitle: '有修改還沒上傳',
  unsyncedLine: '現在登出，這些修改會消失。連上網路等它上傳完再登出比較安全。',
  stayIn: '先不要登出',
  signOutAnyway: '仍要登出',
  signOutFailedTitle: '沒有登出',
  signOutFailedLine: '請再試一次。',
};

// The sign-in checks and error messages from src/auth come only in Chinese. Until they return
// codes instead (asked of the data-layer team), English users get them translated here.
const authMessagesEn: Record<string, string> = {
  'Email 或密碼不正確。': 'The email or password is wrong.',
  '這個 Email 格式不正確。': 'This email doesn’t look right.',
  '密碼至少需要 6 個字元。': 'Use at least 6 characters for the password.',
  '發生問題，請再試一次。': 'Something went wrong. Please try again.',
  '這個 Email 已經註冊過，請直接登入。': 'This email already has an account. Please sign in.',
  '目前沒有網路，連上網路後再試一次。': 'You’re offline. Connect to the internet and try again.',
  '嘗試次數太多，請稍後再試。': 'Too many tries. Please wait a moment and try again.',
  '這個帳號已停用。': 'This account has been turned off.',
  '請輸入 Email。': 'Enter your email.',
  '請輸入密碼。': 'Enter your password.',
  '請輸入名字，對方會看到這個名字。': 'Enter your name. The people you share with will see it.',
};

export type Language = 'en' | 'zh-Hant';

export function pickLanguage(languageCode: string | null | undefined): Language {
  return languageCode === 'zh' ? 'zh-Hant' : 'en';
}

let language: Language = pickLanguage(getLocales()[0]?.languageCode);

export function setLanguageForTests(next: Language) {
  language = next;
}

export function t(key: TextKey): string {
  return language === 'zh-Hant' ? zhHant[key] : en[key];
}

// Shows a message from src/auth in the user's language.
export function authText(message: string): string {
  return language === 'zh-Hant' ? message : authMessagesEn[message] ?? message;
}
