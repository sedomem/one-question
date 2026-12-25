// Replaces src/lib/google in tests. Own file: it must not import anything that loads the module it replaces.
import { ApiError } from '../../src/lib/util';

export const deletedAuth: string[] = [];
export const googleMock = async (orig: () => Promise<any>) => ({
  ...(await orig()),
  accessToken: async () => 'tok',
  serviceAccount: () => ({ client_email: 'x', private_key: 'test-key' }),
  deleteAuthUser: async (_e: unknown, uid: string) => void deletedAuth.push(uid),
  verifyIdToken: async (_e: unknown, t: string) => {
    if (t === 'expired') throw new ApiError(401, 'UNAUTHENTICATED', 'Token expired');
    return t.startsWith('anon:') ? { uid: t.slice(5), anonymous: true } : { uid: t };
  },
});
