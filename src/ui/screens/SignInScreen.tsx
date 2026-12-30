import { useEffect, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authErrorMessage } from '../../auth/authErrors';
import { validateSignIn, validateSignUp } from '../../auth/validateCredentials';
import { MealType } from '../../model/mealPlan';
import { Button } from '../components/Button';
import { authText, t } from '../i18n';
import { MealTypeIcon } from '../icons';
import { colors, fonts, mealTypeLook } from '../theme';

export type SignInScreenProps = {
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
};

type Step = 'welcome' | 'signIn' | 'signUp';
type FieldErrors = Partial<Record<'name' | 'email' | 'password', string>>;

// Google sign-in comes in Phase 3 (docs/roadmap.md), so the design's "Continue with
// Google" is left out for now.
export function SignInScreen(props: SignInScreenProps) {
  const [step, setStep] = useState<Step>('welcome');
  return step === 'welcome' ? (
    <Welcome onSignUp={() => setStep('signUp')} onSignIn={() => setStep('signIn')} />
  ) : (
    <EmailForm {...props} mode={step} onMode={setStep} onBack={() => setStep('welcome')} />
  );
}

// New people go straight to creating an account, the usual first step; returning ones sign in (#17).
function Welcome({ onSignUp, onSignIn }: { onSignUp: () => void; onSignIn: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.welcome, { paddingBottom: insets.bottom + 44 }]}>
      <View style={styles.art} accessible={false} importantForAccessibility="no-hide-descendants">
        <View style={styles.band} />
        <View style={[styles.plate, styles.plateMine]}>
          <MealTypeIcon type={MealType.Cook} size={78} color={mealTypeLook[MealType.Cook].line} strokeWidth={1.7} />
        </View>
        <View style={[styles.plate, styles.plateTheirs]}>
          <MealTypeIcon
            type={MealType.Leftovers}
            size={60}
            color={mealTypeLook[MealType.Leftovers].line}
            strokeWidth={1.7}
          />
        </View>
      </View>
      <View style={styles.headline}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('welcomeTitle')}
        </Text>
        <Text style={styles.subtitle}>{t('welcomeLine')}</Text>
      </View>
      <View style={styles.entries}>
        <Button label={t('signUpButton')} onPress={onSignUp} />
        <Button label={t('haveAccount')} variant="text" onPress={onSignIn} />
      </View>
    </View>
  );
}

type EmailFormProps = SignInScreenProps & {
  mode: 'signIn' | 'signUp';
  onMode: (mode: 'signIn' | 'signUp') => void;
  onBack: () => void;
};

function EmailForm({ signIn, signUp, mode, onMode, onBack }: EmailFormProps) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const isSignUp = mode === 'signUp';

  // Android's back button returns to the welcome screen instead of leaving the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!submitting) onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack, submitting]);

  const submit = async () => {
    // The return key bypasses the disabled button.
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
      // On success the auth gate replaces this screen.
    } catch (error) {
      setFormError(authText(authErrorMessage(error)));
      setSubmitting(false);
    }
  };

  const switchMode = () => {
    onMode(isSignUp ? 'signIn' : 'signUp');
    setFieldErrors({});
    setFormError(null);
  };

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.form, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Button label={t('back')} variant="text" onPress={onBack} disabled={submitting} style={styles.back} />
        <Text accessibilityRole="header" style={styles.formTitle}>
          {isSignUp ? t('signUpTitle') : t('signInTitle')}
        </Text>
        {isSignUp && (
          <Field
            label={t('name')}
            value={name}
            onChangeText={setName}
            error={fieldErrors.name}
            textContentType="name"
            autoComplete="name"
          />
        )}
        <Field
          label={t('email')}
          value={email}
          onChangeText={setEmail}
          error={fieldErrors.email}
          // Invites are matched by email, so the wrong address means no invite (ADR-0006).
          hint={isSignUp ? t('invitedEmailHint') : undefined}
          keyboardType="email-address"
          autoCapitalize="none"
          textContentType="emailAddress"
          autoComplete="email"
        />
        <Field
          label={t('password')}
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
          <Text accessibilityRole="alert" style={styles.error}>
            {formError}
          </Text>
        )}
        <Button label={isSignUp ? t('signUpButton') : t('signInButton')} onPress={submit} busy={submitting} />
        <Button
          label={isSignUp ? t('toSignIn') : t('toSignUp')}
          variant="text"
          onPress={switchMode}
          disabled={submitting}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  error,
  hint,
  ...inputProps
}: TextInputProps & { label: string; error?: string; hint?: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCorrect={false}
        placeholderTextColor={colors.inkMuted}
        style={[styles.input, error ? styles.inputError : null]}
        {...inputProps}
      />
      {error ? (
        <Text style={styles.error}>{authText(error)}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

const plateShadow = {
  shadowColor: colors.shadowCard,
  shadowOpacity: 0.2,
  shadowRadius: 11,
  shadowOffset: { width: 0, height: 10 },
  elevation: 6,
};

const styles = StyleSheet.create({
  welcome: { flex: 1, backgroundColor: colors.card, paddingHorizontal: 24, justifyContent: 'flex-end', gap: 32 },
  art: { ...StyleSheet.absoluteFill, bottom: undefined, height: 480 },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 178,
    height: 166,
    backgroundColor: colors.selected,
    borderTopWidth: 3,
    borderBottomWidth: 3,
    borderColor: colors.clothLine,
  },
  plate: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderColor: colors.line,
    ...plateShadow,
  },
  plateMine: { left: 28, top: 92, width: 246, height: 156, borderRadius: 42, borderWidth: 9, borderColor: colors.me },
  plateTheirs: {
    right: 58,
    top: 290,
    width: 206,
    height: 128,
    borderRadius: 36,
    borderWidth: 9,
    borderColor: colors.partner,
  },
  headline: { gap: 10 },
  entries: { gap: 4 },
  hint: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  title: { fontFamily: fonts.displayBold, fontSize: 42, lineHeight: 46, color: colors.ink },
  subtitle: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25, color: colors.inkSoft },
  page: { flex: 1, backgroundColor: colors.card },
  form: { paddingHorizontal: 24, gap: 16 },
  back: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  formTitle: { fontFamily: fonts.displayBold, fontSize: 32, lineHeight: 36, color: colors.ink, marginBottom: 8 },
  field: { gap: 6 },
  label: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.inkSoft },
  input: {
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: 16,
    paddingHorizontal: 16,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
  },
  inputError: { borderColor: colors.danger },
  error: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.danger },
});
