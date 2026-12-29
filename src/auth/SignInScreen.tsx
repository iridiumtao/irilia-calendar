import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { authErrorMessage } from './authErrors';
import { validateSignIn, validateSignUp } from './validateCredentials';

type Mode = 'signIn' | 'signUp';
type FieldErrors = Partial<Record<'name' | 'email' | 'password', string>>;

export type SignInScreenProps = {
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
};

/**
 * TEMPORARY TEST UI. Not the product design.
 *
 * This screen exists only so the auth flow can be exercised on a device. The
 * real UI is owned by the UI teammate and will replace it; feel free to delete
 * or restyle this file. Keep the behavior it relies on, which lives outside
 * the UI: validateCredentials.ts, authErrors.ts and firebaseAuthService.ts.
 */
export function SignInScreen({ signIn, signUp }: SignInScreenProps) {
  const [mode, setMode] = useState<Mode>('signIn');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSignUp = mode === 'signUp';

  const submit = async () => {
    // The return key bypasses the disabled button, so guard here too.
    if (submitting) return;
    setFormError(null);
    let send: () => Promise<void>;
    if (isSignUp) {
      const result = validateSignUp({ name, email, password });
      if (!result.ok) return setFieldErrors(result.errors);
      const { value } = result;
      send = () => signUp(value.name, value.email, value.password);
    } else {
      const result = validateSignIn({ email, password });
      if (!result.ok) return setFieldErrors(result.errors);
      const { value } = result;
      send = () => signIn(value.email, value.password);
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await send();
      // On success the auth listener replaces this screen, so keep quiet.
    } catch (error) {
      setFormError(authErrorMessage(error));
      setSubmitting(false);
    }
  };

  const switchMode = () => {
    setMode(isSignUp ? 'signIn' : 'signUp');
    setFieldErrors({});
    setFormError(null);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.form}>
        <Text accessibilityRole="header" style={styles.title}>
          {isSignUp ? '建立帳號' : '登入'}
        </Text>

        {isSignUp && (
          <Field
            label="名字"
            value={name}
            onChangeText={setName}
            error={fieldErrors.name}
            textContentType="name"
            autoComplete="name"
          />
        )}
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={fieldErrors.email}
          keyboardType="email-address"
          autoCapitalize="none"
          textContentType="emailAddress"
          autoComplete="email"
        />
        <Field
          label="密碼"
          value={password}
          onChangeText={setPassword}
          error={fieldErrors.password}
          secureTextEntry
          autoCapitalize="none"
          textContentType={isSignUp ? 'newPassword' : 'password'}
          autoComplete={isSignUp ? 'new-password' : 'current-password'}
          onSubmitEditing={submit}
        />

        {formError && (
          <Text accessibilityRole="alert" style={styles.formError}>
            {formError}
          </Text>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: submitting }}
          disabled={submitting}
          onPress={submit}
          style={({ pressed }) => [styles.primary, (pressed || submitting) && styles.dimmed]}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryText}>{isSignUp ? '建立帳號' : '登入'}</Text>
          )}
        </Pressable>

        <Pressable accessibilityRole="button" onPress={switchMode} disabled={submitting}>
          <Text style={styles.link}>{isSignUp ? '已經有帳號？登入' : '還沒有帳號？建立帳號'}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

type FieldProps = React.ComponentProps<typeof TextInput> & { label: string; error?: string };

function Field({ label, error, ...inputProps }: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[styles.input, error ? styles.inputError : null]}
        autoCorrect={false}
        {...inputProps}
      />
      {error && <Text style={styles.fieldError}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', justifyContent: 'center' },
  form: { paddingHorizontal: 24, gap: 16 },
  title: { fontSize: 28, fontWeight: '600', color: '#111', marginBottom: 8 },
  field: { gap: 6 },
  label: { fontSize: 14, color: '#444' },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#111',
  },
  inputError: { borderColor: '#c62828' },
  fieldError: { fontSize: 13, color: '#c62828' },
  formError: { fontSize: 14, color: '#c62828' },
  primary: {
    backgroundColor: '#111',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    minHeight: 48,
    justifyContent: 'center',
  },
  dimmed: { opacity: 0.6 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  link: { color: '#1565c0', fontSize: 15, textAlign: 'center', paddingVertical: 8 },
});
