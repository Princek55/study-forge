import { Capacitor } from '@capacitor/core';
import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';

const REMEMBER_ME_KEY = 'studyforge.auth.remember_me';
const RUNTIME_CONFIG_KEY = 'studyforge.supabase.runtime_config';

export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'runtime' | 'unconfigured';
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
      const keysToClear: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith('sb-')) {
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
      if (getRememberMePreference()) {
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
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

export function getAuthRedirectUrl(): string {
  if (Capacitor.isNativePlatform()) {
    return 'com.studyforge.app://auth/callback';
  }
  if (typeof navigator !== 'undefined' && navigator.userAgent.includes('Electron')) {
    return 'studyforge://auth/callback';
  }
  if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
    return window.location.origin;
  }
  return 'studyforge://auth/callback';
}

export async function handleSupabaseAuthRedirectUrl(
  rawUrl: string
): Promise<{ handled: boolean; isRecovery: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { handled: false, isRecovery: false };

  try {
    const parsed = new URL(rawUrl);
    const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
    const queryParams = parsed.searchParams;

    const accessToken = hashParams.get('access_token') ?? queryParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token') ?? queryParams.get('refresh_token');
    const type = hashParams.get('type') ?? queryParams.get('type');
    const code = queryParams.get('code');
    const tokenHash = queryParams.get('token_hash');

    if (accessToken && refreshToken) {
      const { error } = await client.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) return { handled: true, isRecovery: false, error: error.message };
      return { handled: true, isRecovery: type === 'recovery' };
    }

    if (code) {
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (error) return { handled: true, isRecovery: false, error: error.message };
      return { handled: true, isRecovery: type === 'recovery' };
    }

    if (tokenHash && type) {
      const { error } = await client.auth.verifyOtp({
        token_hash: tokenHash,
        type: type as 'signup' | 'recovery' | 'invite' | 'magiclink' | 'email',
      });
      if (error) return { handled: true, isRecovery: false, error: error.message };
      return { handled: true, isRecovery: type === 'recovery' };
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
