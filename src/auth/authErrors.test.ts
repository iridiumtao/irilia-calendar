import { authErrorMessage } from './authErrors';

const firebaseError = (code: string) => Object.assign(new Error(`[${code}] native`), { code });

describe('authErrorMessage', () => {
  it.each([
    ['auth/invalid-credential', 'Email 或密碼不正確。'],
    ['auth/wrong-password', 'Email 或密碼不正確。'],
    ['auth/user-not-found', 'Email 或密碼不正確。'],
    ['auth/invalid-email', '這個 Email 格式不正確。'],
    ['auth/email-already-in-use', '這個 Email 已經註冊過，請直接登入。'],
    ['auth/account-exists-with-different-credential', '這個 Email 已經有帳號，請用原本的方式登入。'],
    ['auth/weak-password', '密碼至少需要 6 個字元。'],
    ['auth/network-request-failed', '目前沒有網路，連上網路後再試一次。'],
    ['auth/too-many-requests', '嘗試次數太多，請稍後再試。'],
    ['auth/user-disabled', '這個帳號已停用。'],
  ])('maps %s to a message in the user’s words', (code, message) => {
    expect(authErrorMessage(firebaseError(code))).toBe(message);
  });

  it('falls back to a generic message for unknown codes', () => {
    expect(authErrorMessage(firebaseError('auth/internal-error'))).toBe('發生問題，請再試一次。');
  });

  it('falls back to a generic message for values without a code', () => {
    expect(authErrorMessage(new Error('boom'))).toBe('發生問題，請再試一次。');
    expect(authErrorMessage(undefined)).toBe('發生問題，請再試一次。');
    expect(authErrorMessage({ code: 42 })).toBe('發生問題，請再試一次。');
  });
});
