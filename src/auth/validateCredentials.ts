import { INVALID_EMAIL_MESSAGE, WEAK_PASSWORD_MESSAGE } from './authErrors';

// Firebase Authentication's default minimum password length.
const MIN_PASSWORD_LENGTH = 6;

export type SignInInput = { email: string; password: string };
export type SignUpInput = SignInInput & { name: string };

export type Validation<T> =
  | { ok: true; value: T }
  | { ok: false; errors: Partial<Record<keyof T, string>> };

function emailError(email: string): string | undefined {
  if (email === '') return '請輸入 Email。';
  // Firebase does the real format check; this only catches obvious typos early.
  if (!email.includes('@')) return INVALID_EMAIL_MESSAGE;
  return undefined;
}

function toValidation<T>(value: T, errors: Partial<Record<keyof T, string | undefined>>): Validation<T> {
  const present = Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as Partial<Record<keyof T, string>>;
  return Object.keys(present).length === 0 ? { ok: true, value } : { ok: false, errors: present };
}

export function validateSignIn(input: SignInInput): Validation<SignInInput> {
  const value = { email: input.email.trim(), password: input.password };
  return toValidation(value, {
    email: emailError(value.email),
    password: value.password === '' ? '請輸入密碼。' : undefined,
  });
}

export function validateSignUp(input: SignUpInput): Validation<SignUpInput> {
  const value = { name: input.name.trim(), email: input.email.trim(), password: input.password };
  return toValidation(value, {
    name: value.name === '' ? '請輸入名字，對方會看到這個名字。' : undefined,
    email: emailError(value.email),
    password: value.password.length < MIN_PASSWORD_LENGTH ? WEAK_PASSWORD_MESSAGE : undefined,
  });
}
