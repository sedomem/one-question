export interface Env {
  OQ_KV: KVNamespace;
  API_ORIGIN: string;
  ADMIN_EMAIL: string;
  FIREBASE_PROJECT_ID: string;
  MODEL_FAST?: string;
  MODEL_SMART?: string;
  FIREBASE_SA_JSON: string;
  ANTHROPIC_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  EXPO_ACCESS_TOKEN?: string;
}

export interface AuthUser { uid: string; email?: string; emailVerified?: boolean }

export type AppEnv = { Bindings: Env; Variables: { user: AuthUser } };
