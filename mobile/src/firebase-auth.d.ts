// The React Native build of firebase/auth exports getReactNativePersistence, but the default typings do not.
import 'firebase/auth';

declare module 'firebase/auth' {
  export function getReactNativePersistence(storage: unknown): Persistence;
}
