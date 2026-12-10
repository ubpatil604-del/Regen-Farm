import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { fetchAccountMe, updateAccountMe } from '../api/client';
import {
  checkGoogleOAuthEnabled,
  isSupabaseAuthConfigured,
  supabase,
  supabaseProjectRef,
} from '../lib/supabase';
import { useApp } from './AppContext';

const POST_AUTH_REDIRECT_KEY = 'post_auth_redirect';
const AuthContext = createContext(null);

function normalizeSafeRedirectPath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return '/advisory';
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/auth/')) {
    return '/advisory';
  }
  return trimmed;
}

export function getSavedPostAuthRedirect(fallback = '/advisory') {
  try {
    const saved = window.sessionStorage.getItem(POST_AUTH_REDIRECT_KEY);
    return normalizeSafeRedirectPath(saved || fallback);
  } catch {
    return fallback;
  }
}

export function clearSavedPostAuthRedirect() {
  try {
    window.sessionStorage.removeItem(POST_AUTH_REDIRECT_KEY);
  } catch {
    // Ignore storage restriction errors
  }
}

export function AuthProvider({ children }) {
  const { setActiveTaluk, setLang } = useApp();

  const [session, setSession] = useState(null);
  const [accountProfile, setAccountProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(() => Boolean(supabase));
  const [profileLoading, setProfileLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const syncedProfileIdRef = useRef('');

  const applyAccountPreferences = useCallback(
    (profile) => {
      if (!profile || syncedProfileIdRef.current === profile.id) return;
      syncedProfileIdRef.current = profile.id;
      if (profile.default_taluk_id) {
        setActiveTaluk(profile.default_taluk_id);
      }
      if (profile.preferred_lang === 'en' || profile.preferred_lang === 'kn') {
        setLang(profile.preferred_lang);
      }
    },
    [setActiveTaluk, setLang]
  );

  const refreshAccountProfile = useCallback(
    async (explicitToken = null) => {
      const accessToken = explicitToken || session?.access_token;
      if (!accessToken) {
        setAccountProfile(null);
        return null;
      }
      setProfileLoading(true);
      try {
        const profile = await fetchAccountMe(accessToken);
        setAccountProfile(profile);
        applyAccountPreferences(profile);
        return profile;
      } catch (err) {
        setAuthError(err?.message || 'Could not load farmer profile.');
        return null;
      } finally {
        setProfileLoading(false);
      }
    },
    [session?.access_token, applyAccountPreferences]
  );

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return undefined;
    }

    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const nextSession = data?.session || null;
        setSession(nextSession);
        setAuthLoading(false);
        if (nextSession?.access_token) {
          refreshAccountProfile(nextSession.access_token);
        }
      })
      .catch(() => {
        if (active) setAuthLoading(false);
      });

    const { data: subData } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession || null);
      if (nextSession?.access_token) {
        refreshAccountProfile(nextSession.access_token);
      } else {
        syncedProfileIdRef.current = '';
        setAccountProfile(null);
      }
    });

    return () => {
      active = false;
      subData?.subscription?.unsubscribe();
    };
  }, [refreshAccountProfile]);

  const signInWithEmail = useCallback(async ({ email, password }) => {
    if (!supabase) {
      return { error: { message: 'Supabase Auth is not configured in frontend/.env.' } };
    }
    setAuthError('');
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { data: null, error };
    }
    if (data?.session?.access_token) {
      await refreshAccountProfile(data.session.access_token);
    }
    return { data, error: null };
  }, [refreshAccountProfile]);

  const signUpWithEmail = useCallback(
    async ({ email, password, fullName, defaultTalukId, phone, preferredLang = 'en' }) => {
      if (!supabase) {
        return { error: { message: 'Supabase Auth is not configured in frontend/.env.' } };
      }
      setAuthError('');
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            full_name: fullName.trim(),
            default_taluk_id: defaultTalukId || null,
            phone: phone ? phone.trim() : null,
            preferred_lang: preferredLang,
          },
        },
      });
      if (error) {
        return { data: null, error };
      }
      if (data?.session?.access_token) {
        await refreshAccountProfile(data.session.access_token);
      }
      return { data, error: null };
    },
    [refreshAccountProfile]
  );

  const signInWithGoogle = useCallback(async (redirectPath = '/advisory') => {
    if (!supabase) {
      return { error: { code: 'not_configured', message: 'Supabase Auth is not configured in frontend/.env.' } };
    }
    setAuthError('');

    // Verify Google provider is enabled in Supabase before redirecting out of the app
    const status = await checkGoogleOAuthEnabled();
    if (status.enabled === false) {
      const msg = `Google sign-in is not yet enabled on Supabase project "${supabaseProjectRef || 'current'}". Enable the Google provider in Supabase Dashboard -> Authentication -> Providers with your Google Client ID & Secret, or sign in / register with Email below.`;
      setAuthError(msg);
      return {
        data: null,
        error: {
          code: 'google_provider_disabled',
          projectRef: supabaseProjectRef,
          message: msg,
        },
      };
    }

    try {
      window.sessionStorage.setItem(
        POST_AUTH_REDIRECT_KEY,
        normalizeSafeRedirectPath(redirectPath)
      );
    } catch {
      // Ignore storage restriction errors
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });
    if (error) {
      setAuthError(error.message || 'Could not initialize Google sign-in.');
      return { data: null, error };
    }
    return { data, error: null };
  }, []);

  const updateProfile = useCallback(
    async (payload, explicitToken = null) => {
      const accessToken = explicitToken || session?.access_token;
      if (!accessToken) {
        throw new Error('Not signed in.');
      }
      const updated = await updateAccountMe(payload, accessToken);
      setAccountProfile(updated);
      if (updated.default_taluk_id) {
        setActiveTaluk(updated.default_taluk_id);
      }
      if (updated.preferred_lang === 'en' || updated.preferred_lang === 'kn') {
        setLang(updated.preferred_lang);
      }
      return updated;
    },
    [session?.access_token, setActiveTaluk, setLang]
  );

  const signOut = useCallback(async () => {
    syncedProfileIdRef.current = '';
    setAccountProfile(null);
    setSession(null);
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
  }, []);

  const user = session?.user || null;

  const value = useMemo(
    () => ({
      isSupabaseAuthConfigured,
      session,
      user,
      isAuthenticated: Boolean(session?.user),
      accountProfile,
      authLoading,
      profileLoading,
      authError,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      refreshAccountProfile,
      updateProfile,
      signOut,
    }),
    [
      session,
      user,
      accountProfile,
      authLoading,
      profileLoading,
      authError,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      refreshAccountProfile,
      updateProfile,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
