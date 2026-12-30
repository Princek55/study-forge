import type { AuthUserProfile } from '@shared/types';

const CACHED_PROFILE_KEY = 'studyforge.cached_profile.v1';
const LAST_CHAT_CONV_KEY = 'studyforge.last_chat_conv_id.v1';
export const OFFLINE_LOCAL_USER_ID = 'local-offline-user';

export function isOfflineLocalUser(userId: string | null | undefined): boolean {
  return !userId || userId === OFFLINE_LOCAL_USER_ID;
}

/**
 * Safely checks whether the device currently reports network connectivity.
 */
export function getInitialOnlineStatus(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

/**
 * Stores minimal non-sensitive user profile display metadata locally
 * so the workspace can launch offline without waiting on cloud requests.
 * Never stores tokens, passwords, API keys, or raw database dumps.
 */
export function saveCachedUserProfile(profile: AuthUserProfile | null): void {
  try {
    if (!profile) {
      localStorage.removeItem(CACHED_PROFILE_KEY);
      return;
    }
    const minimal: AuthUserProfile = {
      id: profile.id,
      email: profile.email,
      fullName: profile.fullName,
      avatarUrl: profile.avatarUrl,
      planTier: profile.planTier,
      timezone: profile.timezone,
      emailConfirmed: profile.emailConfirmed,
      createdAt: profile.createdAt,
    };
    localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(minimal));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadCachedUserProfile(): AuthUserProfile | null {
  try {
    const raw = localStorage.getItem(CACHED_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUserProfile>;
    if (typeof parsed?.id !== 'string' || !parsed.id.trim()) return null;
    return {
      id: parsed.id,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      fullName: typeof parsed.fullName === 'string' ? parsed.fullName : '',
      avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : null,
      planTier:
        parsed.planTier === 'pro' || parsed.planTier === 'team' ? parsed.planTier : 'free',
      timezone:
        typeof parsed.timezone === 'string'
          ? parsed.timezone
          : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      emailConfirmed: Boolean(parsed.emailConfirmed),
      createdAt:
        typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearCachedProfileOnExplicitSignOut(): void {
  saveCachedUserProfile(null);
}

export function saveLastChatConversationId(id: number | null): void {
  try {
    if (id === null || !Number.isFinite(id) || id <= 0) {
      localStorage.removeItem(LAST_CHAT_CONV_KEY);
    } else {
      localStorage.setItem(LAST_CHAT_CONV_KEY, String(Math.floor(id)));
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadLastChatConversationId(): number | null {
  try {
    const raw = localStorage.getItem(LAST_CHAT_CONV_KEY);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isInteger(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

/**
 * Registers the offline service worker for web/PWA builds only.
 * Capacitor native Android and Electron file:// bundles are already served locally.
 */
export function registerOfflineServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const proto = window.location.protocol;
  if (proto !== 'https:' && proto !== 'http:') return;
  if (window.location.hostname === 'localhost' && window.navigator.userAgent.includes('Electron')) {
    return;
  }
  const isCapacitorNative = Boolean(
    (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  );
  if (isCapacitorNative) return;

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration is optional; bundled offline SQLite still works
    });
  });
}
