import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

const PLACEHOLDER_URLS = [
  'https://your-project-id.supabase.co',
  'your-supabase-url',
];

const PLACEHOLDER_KEYS = [
  'your-supabase-anon-key',
  'your-anon-key',
];

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !PLACEHOLDER_URLS.includes(supabaseUrl) &&
    !PLACEHOLDER_KEYS.includes(supabaseAnonKey) &&
    /^https?:\/\//i.test(supabaseUrl)
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
