import { StyleSheet, View } from 'react-native';

import type { SocialAction, SocialActions } from '../../auth/socialSignIn';
import { t } from '../i18n';
import { colors } from '../theme';
import { EmailForm } from './SignInScreen';

type CreateAccountScreenProps = {
  createAccount: (name: string, email: string, password: string) => Promise<void>;
  social: SocialActions; // links Apple or Google to the guest
  onClose: () => void;
};

// The email, or the Apple or Google account, already has a calendar here. That calendar and the guest's are not merged (ADR-0011), so the
// usual "please sign in" would mislead: signing in means leaving this calendar behind.
const noticeFor = (error: unknown) => {
  switch ((error as { code?: string } | null)?.code) {
    case 'auth/email-already-in-use':
      return { title: t('guestEmailInUse'), line: t('guestEmailInUseLine') };
    case 'auth/credential-already-in-use':
      return { title: t('guestSocialInUse'), line: t('guestSocialInUseLine') };
    default:
      return null;
  }
};

// A guest creates an account and keeps their calendar. Opens over whatever screen they are on.
export function CreateAccountScreen({ createAccount, social, onClose }: CreateAccountScreenProps) {
  const thenClose = (action: SocialAction | undefined): SocialAction | undefined =>
    action &&
    (async () => {
      const done = await action();
      if (done) onClose();
      return done;
    });
  return (
    <View style={styles.page} accessibilityViewIsModal>
      <EmailForm
        mode="signUp"
        line={t('guestAccountLine')}
        noticeFor={noticeFor}
        social={{ apple: thenClose(social.apple), google: thenClose(social.google) }}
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
