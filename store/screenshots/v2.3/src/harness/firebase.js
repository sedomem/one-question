// Auth and Firestore reads answered from window.__FX (see fixtures.mjs). Nothing reaches the network.
const FX = () => window.__FX;
const user = () => {
  const u = FX().user;
  return u && { ...u, providerData: [], getIdToken: async () => 'x', getIdTokenResult: async () => ({ signInProvider: 'google.com' }) };
};
const auth = { currentUser: null };
const snap = (id, data) => ({ id, exists: () => !!data, data: () => data });
export const getApps = () => [];
export const getApp = () => ({});
export const initializeApp = () => ({});
export const getReactNativePersistence = () => ({});
export const initializeAuth = () => auth;
export const getAuth = () => auth;
export const onAuthStateChanged = (a, cb) => {
  auth.currentUser = user();
  setTimeout(() => cb(auth.currentUser), 0);
  // Lets a test sign in and out while the app runs.
  window.__setUser = (u) => {
    FX().user = u;
    auth.currentUser = user();
    cb(auth.currentUser);
  };
  return () => {};
};
export const signInAnonymously = async () => window.__setUser({ uid: 'anon', isAnonymous: true });
export const signInWithCredential = async () => {};
export const linkWithCredential = async () => {};
export const signOut = async () => window.__setUser(null);
export const GoogleAuthProvider = { credential: () => ({}) };
export const OAuthProvider = class {};
export const getFirestore = () => ({});
export const collection = (_, name) => ({ name });
export const doc = (_, name, id) => ({ name, id });
export const documentId = () => '__name__';
export const query = (c) => c;
export const where = () => null;
export const orderBy = () => null;
export const limit = () => null;
export const startAfter = () => null;
export const getDoc = async ({ name, id }) => snap(id, FX().db?.[name]?.[id]);
export const getDocs = async ({ name }) => ({ docs: Object.entries(FX().db?.[name] ?? {}).map(([id, d]) => snap(id, d)) });
