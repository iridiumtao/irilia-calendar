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

  test('another account never gets the name, and seeing it does not clear the pending name', () => {
    const names = createSignUpName();
    names.remember('b@example.com', 'Bo');
    expect(names.displayNameOf(user('a@example.com'))).toBeNull();
    expect(names.displayNameOf(null)).toBeNull();
    expect(names.displayNameOf(user('b@example.com'))).toBe('Bo');
  });

  test('forget clears only the sign-up that remembered it', () => {
    const names = createSignUpName();
    const a = names.remember('a@example.com', 'Alex');
    const b = names.remember('b@example.com', 'Bo');
    names.forget(a);
    expect(names.displayNameOf(user('b@example.com'))).toBe('Bo');
    names.forget(b);
    expect(names.displayNameOf(user('b@example.com'))).toBeNull();
  });
});
