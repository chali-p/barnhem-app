import { createClient, SupabaseClient } from '@supabase/supabase-js';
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
  displayName?: string | null;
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
