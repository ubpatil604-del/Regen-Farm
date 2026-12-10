import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseAuthConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-ref') &&
    !supabaseAnonKey.includes('your-supabase')
);

export const supabaseProjectRef = (() => {
  try {
    const host = new URL(supabaseUrl).hostname;
    return host.split('.')[0] || '';
  } catch {
    return '';
  }
})();

export const supabase = isSupabaseAuthConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
      },
    })
  : null;

/**
 * Inspect Supabase Auth /auth/v1/settings to verify whether Google OAuth is enabled
 * before redirecting the browser into /auth/v1/authorize.
 */
export async function checkGoogleOAuthEnabled() {
  if (!isSupabaseAuthConfigured) {
    return { configured: false, enabled: false };
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!resp.ok) {
      return { configured: true, enabled: null };
    }
    const data = await resp.json();
    const googleEnabled = data?.external?.google;
    return {
      configured: true,
      enabled: typeof googleEnabled === 'boolean' ? googleEnabled : null,
    };
  } catch {
    return { configured: true, enabled: null };
  } finally {
    clearTimeout(timeoutId);
  }
}
