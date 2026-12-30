import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearCachedProfileOnExplicitSignOut,
  isOfflineLocalUser,
  loadCachedUserProfile,
  loadLastChatConversationId,
  OFFLINE_LOCAL_USER_ID,
  saveCachedUserProfile,
  saveLastChatConversationId,
} from '../src/services/offlineCache';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe('offlineCache', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('caches and restores minimal non-sensitive user profile for offline launch', () => {
    saveCachedUserProfile({
      id: 'user-123',
      email: 'student@example.com',
      fullName: 'Ada Lovelace',
      avatarUrl: null,
      planTier: 'free',
      timezone: 'Asia/Kolkata',
      emailConfirmed: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    const loaded = loadCachedUserProfile();
    expect(loaded).not.toBeNull();
    expect(loaded?.id).toBe('user-123');
    expect(loaded?.fullName).toBe('Ada Lovelace');

    saveCachedUserProfile(null);
    expect(loadCachedUserProfile()).toBeNull();
  });

  it('persists and clears the last active chatbot conversation ID', () => {
    saveLastChatConversationId(42);
    expect(loadLastChatConversationId()).toBe(42);

    saveLastChatConversationId(null);
    expect(loadLastChatConversationId()).toBeNull();
  });

  it('distinguishes anonymous local offline workspace from signed-in cloud accounts', () => {
    expect(isOfflineLocalUser(null)).toBe(true);
    expect(isOfflineLocalUser(OFFLINE_LOCAL_USER_ID)).toBe(true);
    expect(isOfflineLocalUser('a1b2c3d4-e5f6-7890-abcd-ef1234567890')).toBe(false);

    saveCachedUserProfile({
      id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      email: 'student@example.com',
      fullName: 'Ada Lovelace',
      avatarUrl: null,
      planTier: 'free',
      timezone: 'Asia/Kolkata',
      emailConfirmed: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(loadCachedUserProfile()).not.toBeNull();
    clearCachedProfileOnExplicitSignOut();
    expect(loadCachedUserProfile()).toBeNull();
  });
});
