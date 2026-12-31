import { useEffect, useState, type ReactNode } from 'react';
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
import type { SocialActions } from '../../auth/socialSignIn';
import { validateSignIn, validateSignUp } from '../../auth/validateCredentials';
import { MealType } from '../../model/mealPlan';
import { Button } from '../components/Button';
import { Notice } from '../components/Notice';
import { Paws } from '../components/Paws';
import { SocialButtons, type SocialProvider } from '../components/SocialButtons';
import { authText, t } from '../i18n';
import { MealTypeIcon } from '../icons';
import { colors, fonts, mealTypeLook } from '../theme';

export type SignInScreenProps = {
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signInAsGuest: () => Promise<void>;
  social: SocialActions; // Apple and Google, the same for new and returning people
};

type Step = 'welcome' | 'signIn' | 'signUp';
type FieldErrors = Partial<Record<'name' | 'email' | 'password', string>>;

// Apple and Google are on the email form, not here as in the design: signing up, signing in and a
// guest's new account all use that form, and this screen has no room for two more buttons.
export function SignInScreen(props: SignInScreenProps) {
  const [step, setStep] = useState<Step>('welcome');
  return step === 'welcome' ? (
    <Welcome
      onSignUp={() => setStep('signUp')}
      onSignIn={() => setStep('signIn')}
      signInAsGuest={props.signInAsGuest}
    />
  ) : (
    <EmailForm
      signIn={props.signIn}
      signUp={props.signUp}
      social={props.social}
      mode={step}
      onMode={setStep}
      onBack={() => setStep('welcome')}
    />
  );
}

// New people go straight to creating an account, the usual first step; returning ones sign in (#17).
function Welcome({
  onSignUp,
  onSignIn,
  signInAsGuest,
}: {
  onSignUp: () => void;
  onSignIn: () => void;
  signInAsGuest: () => Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startAsGuest = async () => {
    setError(null);
    setStarting(true);
    try {
      await signInAsGuest();
      // On success the auth gate replaces this screen.
    } catch (failure) {
      setError(signInError(failure));
      setStarting(false);
    }
  };

  return (
    <View style={[styles.welcome, { paddingBottom: insets.bottom + 44 }]}>
      <View style={styles.art} accessible={false} importantForAccessibility="no-hide-descendants">
        <View style={styles.band} />
        <Plate style={styles.plateMine} radius={42} ring={colors.me}>
          <MealTypeIcon type={MealType.Cook} size={78} color={mealTypeLook[MealType.Cook].line} strokeWidth={1.7} />
        </Plate>
        <Plate style={styles.plateTheirs} radius={36} ring={colors.partner}>
          <MealTypeIcon
            type={MealType.Leftovers}
            size={60}
            color={mealTypeLook[MealType.Leftovers].line}
            strokeWidth={1.7}
          />
        </Plate>
        <Paws top={290} width={74} height={126} />
      </View>
      <View style={styles.headline}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('welcomeTitle')}
        </Text>
        <Text style={styles.subtitle}>{t('welcomeLine')}</Text>
      </View>
      <View style={styles.entries}>
        {error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        <Button label={t('signUpButton')} onPress={onSignUp} disabled={starting} />
        <Button label={t('startAsGuest')} variant="outline" onPress={startAsGuest} busy={starting} />
        <Button label={t('haveAccount')} variant="text" onPress={onSignIn} disabled={starting} />
      </View>
    </View>
  );
}

// The design's plate: a coloured ring inside the edge, and a thin line around the middle.
function Plate(props: { style: object; radius: number; ring: string; children: ReactNode }) {
  return (
    <View style={[styles.plate, props.style, { borderRadius: props.radius }]}>
      <View style={[styles.plateRing, { borderColor: props.ring, borderRadius: props.radius - 6 }]}>
        <View style={[styles.plateLine, { borderRadius: props.radius - 20 }]}>{props.children}</View>
      </View>
    </View>
  );
}

type ErrorNotice = { title: string; line: string };

const signInError = (error: unknown) => authText(authErrorMessage(error));

type EmailFormProps = {
  signUp: SignInScreenProps['signUp'];
  social: SocialActions;
  onBack: () => void;
  line?: string; // under the title
  noticeFor?: (error: unknown) => ErrorNotice | null; // an error that needs more than a line
} & (
  | { mode: 'signIn' | 'signUp'; signIn: SignInScreenProps['signIn']; onMode: (mode: 'signIn' | 'signUp') => void }
  // Only creating an account, with no way over to signing in (CreateAccountScreen).
  | { mode: 'signUp'; signIn?: undefined; onMode?: undefined }
);

export function EmailForm({ signIn, signUp, social, mode, onMode, onBack, line, noticeFor }: EmailFormProps) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | ErrorNotice | null>(null);
  const [submitting, setSubmitting] = useState<'email' | SocialProvider | null>(null);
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
    if (isSignUp || !signIn) {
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
    setSubmitting('email');
    try {
      await send();
      // On success the auth gate replaces this screen.
    } catch (error) {
      setFormError(noticeFor?.(error) ?? signInError(error));
      setSubmitting(null);
    }
  };

  const continueWith = async (provider: SocialProvider) => {
    const action = social[provider];
    if (submitting || !action) return;
    setFormError(null);
    setFieldErrors({});
    setSubmitting(provider);
    try {
      // Closing Apple's or Google's window is not an error: the form is just as it was.
      if (!(await action())) setSubmitting(null);
    } catch (error) {
      console.warn(`Continuing with ${provider} failed`, error);
      setFormError(noticeFor?.(error) ?? signInError(error));
      setSubmitting(null);
    }
  };

  const switchMode = () => {
    onMode?.(isSignUp ? 'signIn' : 'signUp');
    setFieldErrors({});
    setFormError(null);
  };

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.form, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Button label={t('back')} variant="text" onPress={onBack} disabled={!!submitting} style={styles.back} />
        <Text accessibilityRole="header" style={styles.formTitle}>
          {isSignUp ? t('signUpTitle') : t('signInTitle')}
        </Text>
        {line && <Text style={styles.hint}>{line}</Text>}
        <SocialButtons
          actions={social}
          onPress={continueWith}
          busy={submitting === 'email' ? null : submitting}
          disabled={!!submitting}
        />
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
        {formError && typeof formError === 'object' && <Notice alert title={formError.title} line={formError.line} />}
        {typeof formError === 'string' && (
          <Text accessibilityRole="alert" style={styles.error}>
            {formError}
          </Text>
        )}
        <Button
          label={isSignUp ? t('signUpButton') : t('signInButton')}
          onPress={submit}
          busy={submitting === 'email'}
          disabled={!!submitting}
        />
        {onMode && (
          <Button
            label={isSignUp ? t('toSignIn') : t('toSignUp')}
            variant="text"
            onPress={switchMode}
            disabled={!!submitting}
          />
        )}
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
    padding: 5,
    borderWidth: 1,
    backgroundColor: colors.card,
    borderColor: colors.line,
    ...plateShadow,
  },
  plateRing: { flex: 1, padding: 11, borderWidth: 3 },
  plateLine: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  plateMine: { left: 28, top: 92, width: 246, height: 156 },
  plateTheirs: { right: 58, top: 290, width: 206, height: 128 },
  headline: { gap: 10 },
  entries: { gap: 12 },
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
    borderColor: colors.outline,
    borderRadius: 26,
    paddingHorizontal: 18,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
  },
  inputError: { borderColor: colors.danger },
  error: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.danger },
});
