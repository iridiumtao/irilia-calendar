import { authText, pickLanguage, setLanguageForTests, t } from './i18n';

describe('i18n', () => {
  it('uses Traditional Chinese for any Chinese phone and English otherwise', () => {
    expect(pickLanguage('zh')).toBe('zh-Hant');
    expect(pickLanguage('en')).toBe('en');
    expect(pickLanguage('ja')).toBe('en');
    expect(pickLanguage(null)).toBe('en');
  });

  it('translates auth messages for English and keeps unknown ones as they are', () => {
    setLanguageForTests('en');
    expect(authText('請輸入密碼。')).toBe('Enter your password.');
    expect(authText('未知的訊息')).toBe('未知的訊息');
    setLanguageForTests('zh-Hant');
    expect(authText('請輸入密碼。')).toBe('請輸入密碼。');
    expect(t('signOut')).toBe('登出');
  });
});
