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
  // Sign in with Apple token revocation on account deletion (optional; skipped when missing)
  APPLE_TEAM_ID?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;
  /** Cloudflare rate limiting binding for public endpoints (30 requests / 60 s per key); optional. */
  RL_PUBLIC?: { limit(o: { key: string }): Promise<{ success: boolean }> };
}

export interface AuthUser { uid: string; email?: string; emailVerified?: boolean; /** Guest: Firebase anonymous sign-in without a linked provider. */ anonymous?: boolean }

export type AppEnv = { Bindings: Env; Variables: { user: AuthUser } };
