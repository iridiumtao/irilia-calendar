import { OAuthProvider, GoogleAuthProvider } from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import { createHash } from 'node:crypto';

import { askApple, askGoogle } from './socialIdentity';

jest.mock('@react-native-firebase/auth', () => {
  const credential = jest.fn((params: unknown) => ({ provider: 'apple.com', params }));
  return {
    OAuthProvider: jest.fn(() => ({ credential })),
    GoogleAuthProvider: { credential: jest.fn((idToken: string) => ({ provider: 'google.com', idToken })) },
  };
});
jest.mock('expo-apple-authentication', () => ({
  signInAsync: jest.fn(),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));
jest.mock('expo-crypto', () => {
  const crypto = jest.requireActual('node:crypto');
  return {
    randomUUID: () => crypto.randomUUID(),
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: async (_: string, data: string) => crypto.createHash('sha256').update(data).digest('hex'),
  };
});
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(() => Promise.resolve(true)),
    signOut: jest.fn(() => Promise.resolve(null)),
    signIn: jest.fn(),
  },
}));

const appleSignIn = AppleAuthentication.signInAsync as jest.Mock;
const googleSignIn = GoogleSignin.signIn as jest.Mock;
const googleUser = (data: object) => ({ type: 'success', data: { idToken: 'google-token', user: { name: 'Leo' }, ...data } });

beforeEach(() => jest.clearAllMocks());

describe('askApple', () => {
  it('gives Apple the hashed nonce and Firebase the one it came from', async () => {
    appleSignIn.mockResolvedValue({ identityToken: 'apple-token', fullName: { givenName: 'Mia', familyName: 'Chen' } });
    const identity = await askApple();
    const { nonce } = appleSignIn.mock.calls[0][0];
    const { idToken, rawNonce, fullName } = (identity?.credential as unknown as { params: Record<string, string> }).params;
    expect(OAuthProvider).toHaveBeenCalledWith('apple.com');
    expect(idToken).toBe('apple-token');
    expect(createHash('sha256').update(rawNonce).digest('hex')).toBe(nonce);
    expect(fullName).toEqual({ givenName: 'Mia', familyName: 'Chen' });
    expect(identity?.name).toBe('Mia');
  });

  it('has no name on later sign-ins, when Apple no longer sends it', async () => {
    appleSignIn.mockResolvedValue({ identityToken: 'apple-token', fullName: { givenName: null, familyName: null } });
    expect((await askApple())?.name).toBeNull();
  });

  it('is null when closed, and passes other errors on', async () => {
    appleSignIn.mockRejectedValue({ code: 'ERR_REQUEST_CANCELED' });
    await expect(askApple()).resolves.toBeNull();
    const failed = { code: 'ERR_REQUEST_FAILED' };
    appleSignIn.mockRejectedValue(failed);
    await expect(askApple()).rejects.toBe(failed);
  });

  it('stays quiet when iOS has already said to sign in to an Apple Account', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    appleSignIn.mockRejectedValue({ code: 'ERR_REQUEST_UNKNOWN' });
    await expect(askApple()).resolves.toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('askGoogle', () => {
  it('forgets the last Google account first, so the person can choose', async () => {
    googleSignIn.mockResolvedValue(googleUser({}));
    const identity = await askGoogle('web-client');
    expect(GoogleSignin.configure).toHaveBeenCalledWith({ webClientId: 'web-client' });
    expect((GoogleSignin.signOut as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
      googleSignIn.mock.invocationCallOrder[0],
    );
    expect(GoogleAuthProvider.credential).toHaveBeenCalledWith('google-token');
    expect(identity?.name).toBe('Leo');
  });

  it('is null when closed', async () => {
    googleSignIn.mockResolvedValue({ type: 'cancelled', data: null });
    await expect(askGoogle('web-client')).resolves.toBeNull();
  });

  it('fails when Google sends no token, which means the client id is wrong', async () => {
    googleSignIn.mockResolvedValue(googleUser({ idToken: null }));
    await expect(askGoogle('web-client')).rejects.toThrow('ID token');
  });

  it('reports being offline the way Firebase does', async () => {
    googleSignIn.mockRejectedValue({ code: '7' });
    await expect(askGoogle('web-client')).rejects.toMatchObject({ code: 'auth/network-request-failed' });
  });
});
