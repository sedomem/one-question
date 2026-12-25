import AsyncStorage from '@react-native-async-storage/async-storage';
import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import {
  type AuthCredential,
  GoogleAuthProvider,
  linkWithCredential,
  OAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithCredential,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from '@/lib/config';
import { utcDate } from '@/lib/date';
import { auth } from '@/lib/firebase';
import {
  guestMe,
  isDeadSession,
  isExistingAccount,
  isUsedAppleCredential,
  keepMerge,
  MERGE_TTL_MS,
  mergeMe,
  mergeUsable,
  type PendingMerge,
} from '@/lib/guestLogic';
import type { MeResponse } from '@/lib/types';

const K_ONBOARDED = 'oq:onboarded';
const K_GUEST = 'oq:guest';
const K_AGE = 'oq:age13';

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
  /** Browsing without a real account. Stays true for anonymous users so losing that session returns to Today. */
  guest: boolean;
  /** Firebase anonymous session (a guest who has answered). `me.guest` is then true. */
  isAnonymous: boolean;
  /** Real account with a finished profile. */
  isMember: boolean;
  /** 13+ and terms accepted on this device (shown on the welcome screen or under the options). */
  ageOk: boolean;
  confirmAge: () => void;
  /** Opens an anonymous session if nobody is signed in. False when it is unavailable (disabled, offline). */
  ensureGuest: () => Promise<boolean>;
  onboarded: boolean;
  me: MeResponse | null;
  meStatus: MeStatus;
  refreshMe: () => Promise<MeResponse | null>;
  setMe: (m: MeResponse | null | ((p: MeResponse | null) => MeResponse | null)) => void;
  completeOnboarding: () => void;
  continueAsGuest: () => void;
  signInGoogle: () => Promise<boolean>;
  signInApple: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

/** One round of the Apple window. Null when the user closed it. */
async function appleCredential(): Promise<AuthCredential | null> {
  const rawNonce = Crypto.randomUUID() + Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  try {
    const cred = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
    if (!cred.identityToken) throw new Error('No identityToken');
    return new OAuthProvider('apple.com').credential({ idToken: cred.identityToken, rawNonce });
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { lang, setLang } = useI18n();
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [flagsReady, setFlagsReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [guest, setGuest] = useState(false);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [meStatus, setMeStatus] = useState<MeStatus>('idle');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [ageOk, setAgeOk] = useState(false);
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  /** Set while ensureGuest creates a session: that brand-new guest has nothing on the server to load. */
  const creatingGuest = useRef(false);
  const guestSession = useRef<Promise<boolean> | null>(null);
  /** Guest whose answers still have to move into the account that was signed in to. */
  const pendingMerge = useRef<PendingMerge | null>(null);
  const merging = useRef<Promise<void> | null>(null);

  const mergeGuest = useCallback((): Promise<void> => {
    const p = pendingMerge.current;
    if (!mergeUsable(p, auth.currentUser?.uid, Date.now())) return Promise.resolve();
    merging.current ??= api('/v1/guest/merge', { method: 'POST', body: { guestToken: p.token } })
      .then(() => {
        pendingMerge.current = null;
      })
      .catch((e) => {
        // PROFILE_REQUIRED: tried again by the refreshMe that follows the profile form.
        if (!keepMerge(e instanceof ApiError ? e.status : 0, e instanceof ApiError ? e.code : '')) pendingMerge.current = null;
      })
      .finally(() => {
        merging.current = null;
      });
    return merging.current;
  }, []);

  const refreshMe = useCallback(async () => {
    if (!auth.currentUser) return null;
    const { uid, isAnonymous: anonymous } = auth.currentUser;
    setMeStatus((s) => (s === 'ready' ? s : 'loading'));
    try {
      if (!anonymous) await mergeGuest();
      const m = await api<MeResponse>('/v1/me');
      // Signed out / switched account while in flight → drop the stale result. Same for a guest who linked an account meanwhile.
      if (auth.currentUser?.uid !== uid || auth.currentUser.isAnonymous !== anonymous) return null;
      if (!anonymous && !m?.nickname) {
        setMe(null);
        setMeStatus('missing');
        return null;
      }
      const next = anonymous ? guestMe(uid, langRef.current, m) : m;
      setMe((p) => mergeMe(p, next, utcDate()));
      setMeStatus('ready');
      return next;
    } catch (e) {
      if (auth.currentUser?.uid !== uid || auth.currentUser.isAnonymous !== anonymous) return null;
      if (e instanceof ApiError && (e.status === 404 || e.code === 'NOT_FOUND')) {
        setMe(null);
        setMeStatus('missing');
      } else {
        setMeStatus((s) => (s === 'ready' ? s : 'error'));
      }
      return null;
    }
  }, [mergeGuest]);

  const clearGuestFlag = useCallback(() => {
    setGuest(false);
    AsyncStorage.removeItem(K_GUEST).catch(() => {});
  }, []);

  useEffect(() => {
    AsyncStorage.multiGet([K_ONBOARDED, K_GUEST, K_AGE])
      .then(([[, o], [, g], [, a]]) => {
        setOnboarded(o === '1');
        setGuest(g === '1');
        setAgeOk(a === '1');
      })
      .catch(() => {})
      .finally(() => setFlagsReady(true));
    // Fires when the uid changes; linking keeps the uid, so finishLink updates the state itself.
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAnonymous(!!u?.isAnonymous);
      setAuthReady(true);
      if (!u) {
        setMe(null);
        setMeStatus('idle');
        return;
      }
      if (u.isAnonymous && creatingGuest.current) {
        // No loading state here: the guest is in the middle of answering on the Today screen.
        creatingGuest.current = false;
        setMe(guestMe(u.uid, langRef.current));
        setMeStatus('ready');
        return;
      }
      setMe(null);
      setMeStatus('loading');
      if (!u.isAnonymous) clearGuestFlag();
      refreshMe();
    });
  }, [refreshMe, clearGuestFlag]);

  // Profile language wins once known. A guest has no profile: the language chosen on the device stays.
  const profileLang = me?.guest ? undefined : me?.lang;
  useEffect(() => {
    if (profileLang) setLang(profileLang);
  }, [profileLang, setLang]);

  const completeOnboarding = useCallback(() => {
    setOnboarded(true);
    AsyncStorage.setItem(K_ONBOARDED, '1').catch(() => {});
  }, []);

  const continueAsGuest = useCallback(() => {
    setGuest(true);
    AsyncStorage.setItem(K_GUEST, '1').catch(() => {});
  }, []);

  const confirmAge = useCallback(() => {
    setAgeOk(true);
    AsyncStorage.setItem(K_AGE, '1').catch(() => {});
  }, []);

  const ensureGuest = useCallback((): Promise<boolean> => {
    if (auth.currentUser) return Promise.resolve(true);
    guestSession.current ??= (async () => {
      creatingGuest.current = true;
      try {
        await signInAnonymously(auth);
        return true;
      } catch {
        // Provider disabled or no network: the caller falls back to the sign-in flow.
        creatingGuest.current = false;
        return false;
      } finally {
        guestSession.current = null;
      }
    })();
    return guestSession.current;
  }, []);

  /** Guest became a real account with the same uid: the profile form comes next. */
  const finishLink = useCallback(
    async (credential: AuthCredential) => {
      // The server reads the provider from the token, so it needs one issued after linking.
      const provider = await auth.currentUser
        ?.getIdTokenResult(true)
        .then((t) => t.signInProvider)
        .catch(() => null);
      if (provider === 'anonymous') await signInWithCredential(auth, credential).catch(() => {});
      setUser(auth.currentUser);
      setIsAnonymous(false);
      setMe(null);
      setMeStatus('missing');
      clearGuestFlag();
    },
    [clearGuestFlag],
  );

  /**
   * Signs in; a guest is linked so uid, answers and streak stay. If the identity already has an account,
   * signs in to that account and leaves the guest's answers to `mergeGuest`.
   * `again` asks for a new credential when the first one cannot be used twice (Apple).
   */
  const signInWith = useCallback(
    async (credential: AuthCredential, again?: () => Promise<AuthCredential | null>): Promise<boolean> => {
      // A guest session still being opened would otherwise replace the account when it arrives.
      await guestSession.current;
      const current = auth.currentUser;
      if (!current?.isAnonymous) {
        await signInWithCredential(auth, credential);
        return true;
      }
      const guestUid = current.uid;
      // Taken first: after switching accounts the guest can no longer issue one.
      const token = await current.getIdToken(true).catch(() => null);
      try {
        await linkWithCredential(current, credential);
      } catch (e: any) {
        if (e?.code !== 'auth/provider-already-linked') {
          if (!isDeadSession(e) && !isExistingAccount(e)) throw e;
          if (token && isExistingAccount(e)) {
            pendingMerge.current = { token, guestUid, expiresAt: Date.now() + MERGE_TTL_MS };
            // Otherwise this phone would get the daily reminder twice if the merge never succeeds.
            api('/v1/push/register', { method: 'DELETE' }).catch(() => {});
          }
          try {
            // Only a recovered credential with a pendingToken is reusable; a bare Apple id token would lack its nonce.
            const recovered = OAuthProvider.credentialFromError(e);
            const reusable = recovered && (recovered.toJSON() as { pendingToken?: string | null }).pendingToken ? recovered : credential;
            try {
              await signInWithCredential(auth, reusable);
            } catch (e2) {
              if (!again || !isUsedAppleCredential(e2)) throw e2;
              const fresh = await again();
              if (!fresh) {
                pendingMerge.current = null;
                return false;
              }
              await signInWithCredential(auth, fresh);
            }
          } catch (e3) {
            pendingMerge.current = null;
            throw e3;
          }
          return true;
        }
        // Linked by an earlier attempt whose answer was lost on the network.
      }
      await finishLink(credential);
      return true;
    },
    [finishLink],
  );

  const signInGoogle = useCallback(async () => {
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const res = await GoogleSignin.signIn();
      if (!isSuccessResponse(res)) return false;
      const idToken = res.data.idToken;
      if (!idToken) throw new Error('No idToken');
      return await signInWith(GoogleAuthProvider.credential(idToken));
    } catch (e) {
      if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) {
        return false;
      }
      throw e;
    }
  }, [signInWith]);

  const signInApple = useCallback(async () => {
    const credential = await appleCredential();
    return credential ? signInWith(credential, appleCredential) : false;
  }, [signInWith]);

  const signOut = useCallback(async () => {
    pendingMerge.current = null;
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
      isAnonymous,
      isMember: !!user && !isAnonymous && meStatus === 'ready' && !!me?.nickname,
      ageOk,
      confirmAge,
      ensureGuest,
      onboarded,
      me,
      meStatus,
      refreshMe,
      setMe,
      completeOnboarding,
      continueAsGuest,
      signInGoogle,
      signInApple,
      signOut,
    }),
    [authReady, flagsReady, user, guest, isAnonymous, ageOk, confirmAge, ensureGuest, onboarded, me, meStatus, refreshMe, completeOnboarding, continueAsGuest, signInGoogle, signInApple, signOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside provider');
  return v;
}
