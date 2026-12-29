import { createSignUpName } from './signUpName';

const user = (email: string | null, displayName: string | null = null) => ({ email, displayName });

describe('createSignUpName', () => {
  test("Auth's own display name always wins", () => {
    const names = createSignUpName();
    names.remember('a@example.com', 'Form name');
    expect(names.displayNameOf(user('a@example.com', 'Auth name'))).toBe('Auth name');
  });

  test('the account being signed up gets the form name until Auth has one', () => {
    const names = createSignUpName();
    names.remember('A@Example.com', 'Alex');
    expect(names.displayNameOf(user('a@example.com'))).toBe('Alex');
    expect(names.displayNameOf(user('a@example.com'))).toBe('Alex');
  });

  test('nothing is remembered by default', () => {
    expect(createSignUpName().displayNameOf(user('a@example.com'))).toBeNull();
  });

  test('another account never gets the name, and it is forgotten', () => {
    const names = createSignUpName();
    names.remember('a@example.com', 'Alex');
    expect(names.displayNameOf(user('b@example.com'))).toBeNull();
    expect(names.displayNameOf(user('a@example.com'))).toBeNull();
  });

  test('signing out forgets the name', () => {
    const names = createSignUpName();
    names.remember('a@example.com', 'Alex');
    expect(names.displayNameOf(null)).toBeNull();
    expect(names.displayNameOf(user('a@example.com'))).toBeNull();
  });

  test('forget clears it, for a failed sign-up', () => {
    const names = createSignUpName();
    names.remember('a@example.com', 'Alex');
    names.forget();
    expect(names.displayNameOf(user('a@example.com'))).toBeNull();
  });
});
