import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from 'expo-apple-authentication';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { SocialActions } from '../../auth/socialSignIn';
import { t } from '../i18n';
import { colors, fonts } from '../theme';
import { Tap } from './Tap';

export type SocialProvider = keyof SocialActions;

type SocialButtonsProps = {
  actions: SocialActions;
  onPress: (provider: SocialProvider) => void;
  busy: SocialProvider | null; // the one being signed in with
  disabled: boolean;
};

// "Continue with Apple" and "Continue with Google", above the email form. Renders nothing when this
// phone offers neither.
export function SocialButtons({ actions, onPress, busy, disabled }: SocialButtonsProps) {
  if (!actions.apple && !actions.google) return null;
  return (
    <View style={styles.group}>
      {actions.apple && (
        // Apple's own button: its look and wording are part of the App Store rules.
        <View pointerEvents={disabled ? 'none' : 'auto'} style={disabled && styles.dimmed}>
          <AppleAuthenticationButton
            testID="continue-with-apple"
            buttonType={AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={HEIGHT / 2}
            style={styles.apple}
            onPress={() => onPress('apple')}
          />
        </View>
      )}
      {actions.google && (
        <Tap
          accessibilityRole="button"
          accessibilityLabel={t('continueWithGoogle')}
          accessibilityState={{ disabled, busy: busy === 'google' }}
          disabled={disabled}
          onPress={() => onPress('google')}
          style={[styles.google, disabled && styles.dimmed]}
        >
          {busy === 'google' ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <>
              <GoogleLogo />
              <Text style={styles.label}>{t('continueWithGoogle')}</Text>
            </>
          )}
        </Tap>
      )}
      <View style={styles.or}>
        <View style={styles.rule} />
        <Text style={styles.orText}>{t('orWithEmail')}</Text>
        <View style={styles.rule} />
      </View>
    </View>
  );
}

// Google's logo in its own colours, which its branding rules do not allow changing.
function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48" accessible={false} importantForAccessibility="no-hide-descendants">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

const HEIGHT = 56; // as Button

const styles = StyleSheet.create({
  group: { gap: 12 },
  apple: { height: HEIGHT },
  google: {
    minHeight: HEIGHT,
    borderRadius: HEIGHT / 2,
    borderWidth: 1.5,
    borderColor: colors.outline,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  dimmed: { opacity: 0.6 },
  label: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.ink },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  rule: { flex: 1, height: 1, backgroundColor: colors.divider },
  orText: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft },
});
