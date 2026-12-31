import { GoogleAuthProvider, OAuthProvider, type AuthCredential } from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';

import type { Identity } from './socialSignIn';

// Opens Apple's or Google's own window and returns what Firebase needs, or null when it was closed.

const codeOf = (error: unknown) => (error as { code?: unknown } | null | undefined)?.code;

export async function askApple(): Promise<Identity<AuthCredential> | null> {
  // Apple puts the hash in its token and Firebase checks it against the original, so a token stolen
  // from another sign-in is refused.
  const rawNonce = Crypto.randomUUID();
  const nonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let result: AppleAuthentication.AppleAuthenticationCredential;
  try {
    result = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce,
    });
  } catch (error) {
    if (codeOf(error) === 'ERR_REQUEST_CANCELED') return null;
    // Without an Apple Account on the phone, iOS says so itself and then reports only this. Logged, as
    // a build without the Sign in with Apple capability fails the same way.
    if (codeOf(error) === 'ERR_REQUEST_UNKNOWN') {
      console.warn('Apple sign-in ended for an unknown reason', error);
      return null;
    }
    throw error;
  }
  const { identityToken, fullName } = result;
  if (!identityToken) throw new Error('Apple returned no identity token');
  return {
    // Apple sends the name only the first time. Firebase stores it with a new account, so the
    // calendar created right after sign-in has it.
    credential: new OAuthProvider('apple.com').credential({
      idToken: identityToken,
      rawNonce,
      fullName: fullName ?? undefined,
    }),
    name: fullName?.givenName || fullName?.familyName || null,
  };
}

const GOOGLE_NETWORK_ERROR = '7'; // Android's CommonStatusCodes.NETWORK_ERROR

export async function askGoogle(webClientId: string): Promise<Identity<AuthCredential> | null> {
  // The iOS client id comes from GoogleService-Info.plist.
  GoogleSignin.configure({ webClientId });
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Android otherwise reuses the last account without asking, and phones are shared at home.
    await GoogleSignin.signOut();
    const response = await GoogleSignin.signIn();
    if (response.type !== 'success') return null;
    const { idToken, user } = response.data;
    if (!idToken) throw new Error('Google returned no ID token; check GOOGLE_WEB_CLIENT_ID');
    return { credential: GoogleAuthProvider.credential(idToken), name: user.name };
  } catch (error) {
    if (codeOf(error) === GOOGLE_NETWORK_ERROR) {
      throw Object.assign(new Error('Google sign-in is offline'), { code: 'auth/network-request-failed' });
    }
    throw error;
  }
}
