import AsyncStorage from '@react-native-async-storage/async-storage';
import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import {
  GoogleAuthProvider,
  OAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from '@/lib/config';
import { auth } from '@/lib/firebase';
import type { MeResponse } from '@/lib/types';

const K_ONBOARDED = 'oq:onboarded';
const K_GUEST = 'oq:guest';

GoogleSignin.configure({
  webClientId: GOOGLE_WEB_CLIENT_ID || undefined,
  iosClientId: GOOGLE_IOS_CLIENT_ID || undefined,
});

/**
 * Account deletion (App Store 5.1.1(v)): iOS users signed in with Apple re-authorize so the server can
 * revoke their Apple token. Returns undefined when not applicable, null when the user cancelled
 * (abort deletion), otherwise a fresh authorizationCode (valid ~5 min — fetch right before deleting).
 */
export async function appleDeletionCode(): Promise<string | null | undefined> {
  const u = auth.currentUser;
  if (Platform.OS !== 'ios' || !u?.providerData.some((p) => p.providerId === 'apple.com')) return undefined;
  try {
    const cred = await AppleAuthentication.signInAsync({ requestedScopes: [] });
    return cred.authorizationCode ?? undefined;
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return null;
    return undefined; // best-effort: deletion proceeds without revocation
  }
}

export type MeStatus = 'idle' | 'loading' | 'ready' | 'missing' | 'error';

interface AuthCtx {
  ready: boolean;
  user: User | null;
  guest: boolean;
  onboarded: boolean;
  me: MeResponse | null;
  meStatus: MeStatus;
  refreshMe: () => Promise<MeResponse | null>;
  setMe: (m: MeResponse | null | ((p: MeResponse | null) => MeResponse | null)) => void;
  completeOnboarding: () => void;
  continueAsGuest: () => void;
  leaveGuest: () => void;
  signInGoogle: () => Promise<boolean>;
  signInApple: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { setLang } = useI18n();
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [flagsReady, setFlagsReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [guest, setGuest] = useState(false);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [meStatus, setMeStatus] = useState<MeStatus>('idle');

  useEffect(() => {
    AsyncStorage.multiGet([K_ONBOARDED, K_GUEST])
      .then(([[, o], [, g]]) => {
        setOnboarded(o === '1');
        setGuest(g === '1');
      })
      .catch(() => {})
      .finally(() => setFlagsReady(true));
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  const refreshMe = useCallback(async () => {
    if (!auth.currentUser) return null;
    const uid = auth.currentUser.uid;
    setMeStatus((s) => (s === 'ready' ? s : 'loading'));
    try {
      const m = await api<MeResponse>('/v1/me');
      // Signed out / switched account while in flight → drop the stale result.
      if (auth.currentUser?.uid !== uid) return null;
      if (!m?.nickname) {
        setMe(null);
        setMeStatus('missing');
        return null;
      }
      setMe(m);
      setMeStatus('ready');
      return m;
    } catch (e) {
      if (auth.currentUser?.uid !== uid) return null;
      if (e instanceof ApiError && (e.status === 404 || e.code === 'NOT_FOUND')) {
        setMe(null);
        setMeStatus('missing');
      } else {
        setMeStatus((s) => (s === 'ready' ? s : 'error'));
      }
      return null;
    }
  }, []);

  useEffect(() => {
    if (user) {
      setGuest(false);
      AsyncStorage.removeItem(K_GUEST).catch(() => {});
      refreshMe();
    } else {
      setMe(null);
      setMeStatus('idle');
    }
  }, [user, refreshMe]);

  // Profile language wins once known.
  useEffect(() => {
    if (me?.lang) setLang(me.lang);
  }, [me?.lang, setLang]);

  const completeOnboarding = useCallback(() => {
    setOnboarded(true);
    AsyncStorage.setItem(K_ONBOARDED, '1').catch(() => {});
  }, []);

  const continueAsGuest = useCallback(() => {
    setGuest(true);
    AsyncStorage.setItem(K_GUEST, '1').catch(() => {});
  }, []);

  const leaveGuest = useCallback(() => {
    setGuest(false);
    AsyncStorage.removeItem(K_GUEST).catch(() => {});
  }, []);

  const signInGoogle = useCallback(async () => {
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const res = await GoogleSignin.signIn();
      if (!isSuccessResponse(res)) return false;
      const idToken = res.data.idToken;
      if (!idToken) throw new Error('No idToken');
      await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
      return true;
    } catch (e) {
      if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) {
        return false;
      }
      throw e;
    }
  }, []);

  const signInApple = useCallback(async () => {
    const rawNonce = Crypto.randomUUID() + Crypto.randomUUID();
    const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
    try {
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
        nonce: hashed,
      });
      if (!cred.identityToken) throw new Error('No identityToken');
      const provider = new OAuthProvider('apple.com');
      await signInWithCredential(auth, provider.credential({ idToken: cred.identityToken, rawNonce }));
      return true;
    } catch (e: any) {
      if (e?.code === 'ERR_REQUEST_CANCELED') return false;
      throw e;
    }
  }, []);

  const signOut = useCallback(async () => {
    // Best-effort: stop daily pushes to this device for the signed-out account.
    await api('/v1/push/register', { method: 'DELETE' }).catch(() => {});
    try {
      await GoogleSignin.signOut();
    } catch {
      /* not signed in with Google */
    }
    await fbSignOut(auth);
    setMe(null);
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      ready: authReady && flagsReady,
      user,
      guest,
      onboarded,
      me,
      meStatus,
      refreshMe,
      setMe,
      completeOnboarding,
      continueAsGuest,
      leaveGuest,
      signInGoogle,
      signInApple,
      signOut,
    }),
    [authReady, flagsReady, user, guest, onboarded, me, meStatus, refreshMe, completeOnboarding, continueAsGuest, leaveGuest, signInGoogle, signInApple, signOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside provider');
  return v;
}
