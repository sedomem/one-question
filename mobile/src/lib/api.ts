import { auth } from './firebase';
import { API_URL } from './config';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

export async function api<T>(path: string, opts: { method?: Method; body?: unknown; auth?: boolean } = {}): Promise<T> {
  return request<T>(path, opts, false);
}

async function request<T>(path: string, opts: { method?: Method; body?: unknown; auth?: boolean }, forceRefresh: boolean): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const authed = opts.auth !== false && !!auth.currentUser;
  if (opts.auth !== false && auth.currentUser) {
    headers.Authorization = `Bearer ${await auth.currentUser.getIdToken(forceRefresh)}`;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Network error');
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  // Expired/revoked token: retry once with a freshly minted one.
  if (res.status === 401 && authed && !forceRefresh && auth.currentUser) return request<T>(path, opts, true);
  if (!res.ok) {
    const err = data?.error ?? {};
    throw new ApiError(res.status, err.code ?? `HTTP_${res.status}`, err.message ?? res.statusText);
  }
  return data as T;
}

export const isApiError = (e: unknown, code?: string): e is ApiError =>
  e instanceof ApiError && (code === undefined || e.code === code);
