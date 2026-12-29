import { validateSignIn, validateSignUp } from './validateCredentials';

describe('validateSignIn', () => {
  it('accepts a trimmed email and a password', () => {
    expect(validateSignIn({ email: '  a@b.co ', password: 'secret1' })).toEqual({
      ok: true,
      value: { email: 'a@b.co', password: 'secret1' },
    });
  });

  it('reports every empty field at once', () => {
    expect(validateSignIn({ email: '  ', password: '' })).toEqual({
      ok: false,
      errors: { email: '請輸入 Email。', password: '請輸入密碼。' },
    });
  });

  it('rejects an email without @', () => {
    expect(validateSignIn({ email: 'ab.co', password: 'x' })).toEqual({
      ok: false,
      errors: { email: '這個 Email 格式不正確。' },
    });
  });

  it('does not trim the password', () => {
    const result = validateSignIn({ email: 'a@b.co', password: ' pass ' });
    expect(result.ok && result.value.password).toBe(' pass ');
  });
});

describe('validateSignUp', () => {
  it('accepts a name, email and a password of at least 6 characters', () => {
    expect(validateSignUp({ name: ' Iri ', email: 'a@b.co', password: '123456' })).toEqual({
      ok: true,
      value: { name: 'Iri', email: 'a@b.co', password: '123456' },
    });
  });

  it('requires a name', () => {
    expect(validateSignUp({ name: ' ', email: 'a@b.co', password: '123456' })).toEqual({
      ok: false,
      errors: { name: '請輸入名字，對方會看到這個名字。' },
    });
  });

  it('requires a password of at least 6 characters', () => {
    expect(validateSignUp({ name: 'Iri', email: 'a@b.co', password: '12345' })).toEqual({
      ok: false,
      errors: { password: '密碼至少需要 6 個字元。' },
    });
  });
});
