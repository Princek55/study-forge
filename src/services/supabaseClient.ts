import { Capacitor } from '@capacitor/core';
import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';

const REMEMBER_ME_KEY = 'studyforge.auth.remember_me';
const RUNTIME_CONFIG_KEY = 'studyforge.supabase.runtime_config';

export type OAuthProviderId = 'google' | 'github';

export interface ParsedAuthCallback {
  accessToken: string | null;
  refreshToken: string | null;
  type: string | null;
  code: string | null;
  tokenHash: string | null;
  error: string | null;
  errorDescription: string | null;
}

export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'runtime' | 'unconfigured';
}

export function isElectronRenderer(): boolean {
  return typeof navigator !== 'undefined' && navigator.userAgent.includes('Electron');
}

export function usesExternalOAuthBrowser(): boolean {
  return Capacitor.isNativePlatform() || isElectronRenderer();
}

export function getRememberMePreference(): boolean {
  try {
    const val = localStorage.getItem(REMEMBER_ME_KEY);
    return val !== 'false';
  } catch {
    return true;
  }
}

export function setRememberMePreference(remember: boolean): void {
  try {
    localStorage.setItem(REMEMBER_ME_KEY, remember ? 'true' : 'false');
    if (!remember) {
      // Clear any previously persisted Supabase auth keys from localStorage when switching off Remember Me
      // (preserve PKCE code-verifier keys until exchange completes)
      const keysToClear: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith('sb-') && !k.endsWith('-code-verifier')) {
          keysToClear.push(k);
        }
      }
      for (const k of keysToClear) {
        localStorage.removeItem(k);
      }
    }
  } catch {
    // ignore storage errors
  }
}

const dynamicRememberStorage: SupportedStorage = {
  getItem(key: string): string | null {
    try {
      // Always read PKCE code verifiers from localStorage so OAuth survives mobile app backgrounding
      if (key.endsWith('-code-verifier')) {
        return localStorage.getItem(key) ?? sessionStorage.getItem(key);
      }
      if (getRememberMePreference()) {
        return localStorage.getItem(key);
      }
      return sessionStorage.getItem(key) ?? localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      if (key.endsWith('-code-verifier') || getRememberMePreference()) {
        localStorage.setItem(key, value);
        sessionStorage.removeItem(key);
      } else {
        sessionStorage.setItem(key, value);
        localStorage.removeItem(key);
      }
    } catch {
      // ignore storage errors
    }
  },
  removeItem(key: string): void {
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  },
};

export function getSupabasePublicConfig(): SupabasePublicConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey, source: 'env' };
  }

  try {
    const raw = localStorage.getItem(RUNTIME_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { url?: string; anonKey?: string };
      if (parsed.url?.trim() && parsed.anonKey?.trim()) {
        return {
          url: parsed.url.trim(),
          anonKey: parsed.anonKey.trim(),
          source: 'runtime',
        };
      }
    }
  } catch {
    // ignore invalid json
  }

  return { url: '', anonKey: '', source: 'unconfigured' };
}

export function saveRuntimeSupabaseConfig(url: string, anonKey: string): void {
  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = anonKey.trim();
  if (!cleanUrl.startsWith('https://')) {
    throw new Error('Supabase Project URL must start with https://');
  }
  if (cleanKey.length < 20) {
    throw new Error('Please enter a valid Supabase Anon (publishable) key.');
  }
  // Basic safety check against accidentally pasting a service_role JWT
  if (cleanKey.split('.').length === 3) {
    try {
      const payload = JSON.parse(atob(cleanKey.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as {
        role?: string;
      };
      if (payload.role === 'service_role') {
        throw new Error('Security blocked: Never enter a service_role key in the client app. Use the anon/publishable key.');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('Security blocked')) {
        throw err;
      }
    }
  }
  localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify({ url: cleanUrl, anonKey: cleanKey }));
  cachedClient = null;
}

export function clearRuntimeSupabaseConfig(): void {
  localStorage.removeItem(RUNTIME_CONFIG_KEY);
  cachedClient = null;
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabasePublicConfig();
  if (!cfg.url || !cfg.anonKey) return null;
  if (!cachedClient) {
    cachedClient = createClient(cfg.url, cfg.anonKey, {
      auth: {
        storage: dynamicRememberStorage,
        flowType: 'pkce',
        autoRefreshToken: true,
        persistSession: true,
        // Electron & Capacitor handle auth callbacks explicitly via deep-link listeners
        detectSessionInUrl: !usesExternalOAuthBrowser(),
      },
    });
  }
  return cachedClient;
}

export function getAuthRedirectUrl(): string {
  if (Capacitor.isNativePlatform()) {
    return 'com.studyforge.app://auth/callback';
  }
  if (isElectronRenderer()) {
    return 'studyforge://auth/callback';
  }
  if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
    return window.location.origin;
  }
  return 'studyforge://auth/callback';
}

export function formatOAuthErrorMessage(provider: OAuthProviderId | null, rawMessage: string): string {
  const msg = rawMessage.trim();
  const lower = msg.toLowerCase();
  const label = provider === 'github' ? 'GitHub' : provider === 'google' ? 'Google' : 'OAuth';
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return `${label} sign-in is not enabled in your Supabase project yet. Enable it in Supabase Dashboard → Authentication → Providers → ${label}.`;
  }
  if (lower.includes('access_denied')) {
    return `${label} sign-in was canceled.`;
  }
  return msg || `${label} sign-in failed.`;
}

export function parseAuthCallbackUrl(rawUrl: string): ParsedAuthCallback | null {
  try {
    const parsed = new URL(rawUrl);
    const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
    const queryParams = parsed.searchParams;

    return {
      accessToken: hashParams.get('access_token') ?? queryParams.get('access_token'),
      refreshToken: hashParams.get('refresh_token') ?? queryParams.get('refresh_token'),
      type: hashParams.get('type') ?? queryParams.get('type'),
      code: queryParams.get('code') ?? hashParams.get('code'),
      tokenHash: queryParams.get('token_hash') ?? hashParams.get('token_hash'),
      error: hashParams.get('error') ?? queryParams.get('error'),
      errorDescription:
        hashParams.get('error_description') ?? queryParams.get('error_description'),
    };
  } catch {
    return null;
  }
}

export function extractAuthErrorFromUrl(rawUrl: string): string | null {
  const params = parseAuthCallbackUrl(rawUrl);
  if (!params || (!params.error && !params.errorDescription)) {
    return null;
  }
  const detail = params.errorDescription?.replace(/\+/g, ' ') || params.error || 'Authentication failed';
  return formatOAuthErrorMessage(null, detail);
}

export async function handleSupabaseAuthRedirectUrl(
  rawUrl: string
): Promise<{ handled: boolean; isRecovery: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { handled: false, isRecovery: false };

  const params = parseAuthCallbackUrl(rawUrl);
  if (!params) {
    return { handled: false, isRecovery: false, error: 'Invalid callback URL' };
  }

  try {
    if (params.error || params.errorDescription) {
      const detail = params.errorDescription?.replace(/\+/g, ' ') || params.error || 'OAuth sign-in failed';
      return {
        handled: true,
        isRecovery: false,
        error: formatOAuthErrorMessage(null, detail),
      };
    }

    if (params.accessToken && params.refreshToken) {
      const { error } = await client.auth.setSession({
        access_token: params.accessToken,
        refresh_token: params.refreshToken,
      });
      if (error) return { handled: true, isRecovery: false, error: error.message };
      return { handled: true, isRecovery: params.type === 'recovery' };
    }

    if (params.code) {
      const { error } = await client.auth.exchangeCodeForSession(params.code);
      if (error) return { handled: true, isRecovery: false, error: error.message };
      return { handled: true, isRecovery: params.type === 'recovery' };
    }

    if (params.tokenHash && params.type) {
      const { error } = await client.auth.verifyOtp({
        token_hash: params.tokenHash,
        type: params.type as 'signup' | 'recovery' | 'invite' | 'magiclink' | 'email',
      });
      if (error) return { handled: true, isRecovery: false, error: error.message };
      return { handled: true, isRecovery: params.type === 'recovery' };
    }
  } catch (err) {
    return {
      handled: false,
      isRecovery: false,
      error: err instanceof Error ? err.message : 'Invalid callback URL',
    };
  }

  return { handled: false, isRecovery: false };
}

export async function startOAuthSignIn(
  provider: OAuthProviderId
): Promise<{ openedExternally: boolean }> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Please configure your Supabase Project URL and Anon Key first.');
  }

  const external = usesExternalOAuthBrowser();
  const options: {
    redirectTo: string;
    skipBrowserRedirect: boolean;
    scopes?: string;
    queryParams?: Record<string, string>;
  } = {
    redirectTo: getAuthRedirectUrl(),
    skipBrowserRedirect: external,
  };

  if (provider === 'google') {
    options.queryParams = { prompt: 'select_account' };
  } else if (provider === 'github') {
    options.scopes = 'read:user user:email';
  }

  const { data, error } = await client.auth.signInWithOAuth({
    provider,
    options,
  });

  if (error) {
    throw new Error(formatOAuthErrorMessage(provider, error.message));
  }

  if (external) {
    if (!data?.url) {
      const label = provider === 'github' ? 'GitHub' : 'Google';
      throw new Error(`Could not start ${label} sign-in: missing authorization URL.`);
    }
    await window.studyforge.openExternalUrl(data.url);
    return { openedExternally: true };
  }

  return { openedExternally: false };
}
