import { StyleSheet, View } from 'react-native';

import { t } from '../i18n';
import { colors } from '../theme';
import { EmailForm } from './SignInScreen';

type CreateAccountScreenProps = {
  createAccount: (name: string, email: string, password: string) => Promise<void>;
  onClose: () => void;
};

// The email already has an account. Its calendar and the guest's are not merged (ADR-0011), so the
// usual "please sign in" would mislead: signing in means leaving this calendar behind.
const IN_USE = ['auth/email-already-in-use', 'auth/credential-already-in-use'];
const noticeFor = (error: unknown) =>
  IN_USE.includes((error as { code?: string } | null)?.code ?? '')
    ? { title: t('guestEmailInUse'), line: t('guestEmailInUseLine') }
    : null;

// A guest creates an account and keeps their calendar. Opens over whatever screen they are on.
export function CreateAccountScreen({ createAccount, onClose }: CreateAccountScreenProps) {
  return (
    <View style={styles.page} accessibilityViewIsModal>
      <EmailForm
        mode="signUp"
        line={t('guestAccountLine')}
        noticeFor={noticeFor}
        signUp={async (name, email, password) => {
          await createAccount(name, email, password);
          onClose();
        }}
        onBack={onClose}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Above settings and the sharing page.
  page: { ...StyleSheet.absoluteFill, zIndex: 40, elevation: 40, backgroundColor: colors.page },
});
