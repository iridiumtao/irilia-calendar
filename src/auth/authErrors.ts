const WRONG_CREDENTIALS = 'Email 或密碼不正確。';

export const INVALID_EMAIL_MESSAGE = '這個 Email 格式不正確。';
export const WEAK_PASSWORD_MESSAGE = '密碼至少需要 6 個字元。';
const FALLBACK = '發生問題，請再試一次。';

// React Native Firebase reports native auth errors as `auth/<code>`.
const MESSAGES: Readonly<Record<string, string>> = {
  'auth/invalid-credential': WRONG_CREDENTIALS,
  'auth/wrong-password': WRONG_CREDENTIALS,
  'auth/user-not-found': WRONG_CREDENTIALS,
  'auth/invalid-email': INVALID_EMAIL_MESSAGE,
  'auth/email-already-in-use': '這個 Email 已經註冊過，請直接登入。',
  // An Apple account whose email was already registered another way.
  'auth/account-exists-with-different-credential': '這個 Email 已經有帳號，請用原本的方式登入。',
  'auth/weak-password': WEAK_PASSWORD_MESSAGE,
  'auth/network-request-failed': '目前沒有網路，連上網路後再試一次。',
  'auth/too-many-requests': '嘗試次數太多，請稍後再試。',
  'auth/user-disabled': '這個帳號已停用。',
};

export function authErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  return (typeof code === 'string' && MESSAGES[code]) || FALLBACK;
}
