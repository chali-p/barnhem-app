import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { Language } from './types/barnhem';

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_ANON_KEY__: string;
declare const __SUPABASE_STORAGE_BUCKET__: string;

const runtimeViteEnv = (
  import.meta as unknown as { env?: Record<string, string | undefined> }
).env;

const cleanEnvVal = (val: unknown): string => {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().replace(/^["']|["']$/g, '').trim();
  if (
    !trimmed ||
    trimmed === 'MY_EXTERNAL_SUPABASE_ANON_KEY' ||
    trimmed === 'EXTERNAL_SUPABASE_ANON_KEY' ||
    trimmed === 'YOUR_SUPABASE_ANON_KEY' ||
    trimmed === 'MY_BARNHEM_STORAGE_BUCKET' ||
    trimmed.startsWith('MISSING_SECRET')
  ) {
    return '';
  }
  return trimmed;
};

const viteRuntimeUrl = cleanEnvVal(runtimeViteEnv?.VITE_SUPABASE_URL);
const viteRuntimeKey = cleanEnvVal(runtimeViteEnv?.VITE_SUPABASE_ANON_KEY);
const definedUrl = cleanEnvVal(typeof __SUPABASE_URL__ === 'string' ? __SUPABASE_URL__ : '');
const definedKey = cleanEnvVal(typeof __SUPABASE_ANON_KEY__ === 'string' ? __SUPABASE_ANON_KEY__ : '');
const definedBucket = cleanEnvVal(
  typeof __SUPABASE_STORAGE_BUCKET__ === 'string' ? __SUPABASE_STORAGE_BUCKET__ : ''
);

export const SUPABASE_URL: string =
  (viteRuntimeUrl && viteRuntimeKey ? viteRuntimeUrl : '') ||
  definedUrl ||
  viteRuntimeUrl ||
  'https://wtlrernwqtggihdysgkp.supabase.co';

export const EXTERNAL_SUPABASE_ANON_KEY: string =
  (viteRuntimeUrl && viteRuntimeKey ? viteRuntimeKey : '') ||
  definedKey ||
  cleanEnvVal(runtimeViteEnv?.VITE_EXTERNAL_SUPABASE_ANON_KEY) ||
  viteRuntimeKey ||
  '';

export const SUPABASE_STORAGE_BUCKET: string =
  cleanEnvVal(runtimeViteEnv?.VITE_SUPABASE_STORAGE_BUCKET) ||
  definedBucket ||
  'barnhem-uploads';

export interface CloudUser {
  id: string;
  uid: string;
  email?: string | null;
  displayName?: string | null;
}

export function toCloudUser(user: User | null | undefined): CloudUser | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    typeof meta.full_name === 'string'
      ? meta.full_name
      : typeof meta.name === 'string'
      ? meta.name
      : null;
  return {
    id: user.id,
    uid: user.id,
    email: user.email ?? null,
    displayName: fullName,
  };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && EXTERNAL_SUPABASE_ANON_KEY);
}

export function getSupabaseConfigError(lang: Language = 'th'): string | null {
  if (isSupabaseConfigured()) return null;
  return lang === 'th'
    ? 'ยังไม่ได้ตั้งค่าคีย์เชื่อมต่อ Supabase (EXTERNAL_SUPABASE_ANON_KEY) กรุณาเพิ่มค่า Anon Key ในการตั้งค่า Secrets ของระบบก่อนเชื่อมต่อฐานข้อมูลค่ะ'
    : 'Supabase Anon Key (EXTERNAL_SUPABASE_ANON_KEY) is not configured in Secrets yet.';
}

export function getSupabaseConfigErrorMessage(lang: Language = 'th'): string {
  return (
    getSupabaseConfigError(lang) ??
    (lang === 'th'
      ? 'ยังไม่ได้เชื่อมต่อฐานข้อมูล Supabase ค่ะ'
      : 'Supabase is not configured.')
  );
}

export function formatSupabaseError(err: unknown): string {
  if (!err) return 'Unknown error';
  if (err instanceof Error) return err.message;
  if (typeof err === 'object') {
    const e = err as {
      message?: unknown;
      code?: unknown;
      details?: unknown;
      hint?: unknown;
    };
    const parts: string[] = [];
    if (typeof e.code === 'string' && e.code) parts.push(`[${e.code}]`);
    if (typeof e.message === 'string' && e.message) parts.push(e.message);
    if (typeof e.details === 'string' && e.details) parts.push(`(${e.details})`);
    if (typeof e.hint === 'string' && e.hint) parts.push(`Hint: ${e.hint}`);
    if (parts.length > 0) return parts.join(' ');
  }
  return String(err);
}

export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(SUPABASE_URL, EXTERNAL_SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })
  : null;

const AUTH_BROADCAST_CHANNEL = 'barnhem_supabase_auth_sync';
const AUTH_SYNC_STORAGE_KEY = 'barnhem_supabase_auth_ping';

type PendingOAuthListener = (url: string | null) => void;
const pendingOAuthListeners = new Set<PendingOAuthListener>();

export function subscribePendingOAuthUrl(listener: PendingOAuthListener): () => void {
  pendingOAuthListeners.add(listener);
  return () => {
    pendingOAuthListeners.delete(listener);
  };
}

export function emitPendingOAuthUrl(url: string | null): void {
  pendingOAuthListeners.forEach((listener) => listener(url));
}

function broadcastAuthSessionUpdate(): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
      bc.postMessage({ type: 'SUPABASE_SESSION_UPDATED', at: Date.now() });
      bc.close();
    }
  } catch {
    // ignore BroadcastChannel errors
  }
  try {
    localStorage.setItem(AUTH_SYNC_STORAGE_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

export type GoogleSignInOutcome = 'redirecting' | 'deferred';

export async function signInWithGoogleCloud(): Promise<GoogleSignInOutcome> {
  if (!supabase) {
    throw new Error(
      getSupabaseConfigError('th') ||
        'Supabase client is not configured (missing EXTERNAL_SUPABASE_ANON_KEY).'
    );
  }

  const redirectTo = window.location.origin;
  let insideIframe = false;
  try {
    insideIframe = window.self !== window.top;
  } catch {
    insideIframe = true;
  }

  if (!insideIframe) {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      throw new Error(error.message);
    }
    return 'redirecting';
  }

  // Inside preview iframe: Google refuses X-Frame-Options inside iframes,
  // so generate the OAuth URL without redirecting the iframe and show a safe new-tab launch button.
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) {
    throw new Error(error.message);
  }
  if (!data?.url) {
    throw new Error('ไม่สามารถสร้างลิงก์เข้าสู่ระบบ Google OAuth ได้ค่ะ');
  }

  emitPendingOAuthUrl(data.url);
  return 'deferred';
}

export async function signOutCloud(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
  broadcastAuthSessionUpdate();
}

export function subscribeCloudAuth(
  onAuthChange: (user: CloudUser | null) => void,
  onAuthError?: (err: Error) => void
): () => void {
  if (!supabase) {
    onAuthChange(null);
    return () => {};
  }

  let active = true;
  let lastUserKey = '__init__';

  const emitUser = (user: User | null) => {
    if (!active) return;
    const mapped = toCloudUser(user);
    const nextKey = mapped ? `${mapped.id}:${mapped.email ?? ''}` : 'null';
    if (nextKey === lastUserKey) return;
    lastUserKey = nextKey;
    if (mapped) {
      emitPendingOAuthUrl(null);
    }
    onAuthChange(mapped);
  };

  const hadOAuthParams =
    typeof window !== 'undefined' &&
    (window.location.search.includes('code=') ||
      window.location.hash.includes('access_token=') ||
      window.location.search.includes('error_description='));

  const syncCurrentSession = async () => {
    if (!supabase || !active) return;
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        onAuthError?.(new Error(error.message));
        return;
      }
      emitUser(data.session?.user ?? null);
      if (hadOAuthParams && data.session?.user) {
        broadcastAuthSessionUpdate();
        try {
          const cleanUrl = `${window.location.origin}${window.location.pathname}`;
          window.history.replaceState({}, document.title, cleanUrl);
        } catch {
          // ignore history errors
        }
      }
    } catch (err) {
      onAuthError?.(err instanceof Error ? err : new Error(String(err)));
    }
  };

  void syncCurrentSession();

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    emitUser(session?.user ?? null);
    if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') {
      broadcastAuthSessionUpdate();
    }
  });

  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
      bc.onmessage = () => {
        void syncCurrentSession();
      };
    }
  } catch {
    bc = null;
  }

  const handleStorage = (e: StorageEvent) => {
    if (
      e.key === AUTH_SYNC_STORAGE_KEY ||
      (e.key && e.key.startsWith('sb-'))
    ) {
      void syncCurrentSession();
    }
  };
  window.addEventListener('storage', handleStorage);

  const handleFocus = () => {
    void syncCurrentSession();
  };
  window.addEventListener('focus', handleFocus);

  return () => {
    active = false;
    subscription.unsubscribe();
    if (bc) {
      bc.close();
    }
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('focus', handleFocus);
  };
}
