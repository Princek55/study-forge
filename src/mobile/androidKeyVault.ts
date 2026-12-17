import type { AiProviderType, ApiKeyStatus } from '@shared/types';

const VAULT_STORAGE_KEY = 'studyforge.encrypted_vault.v1';
const CRYPTO_IDB_NAME = 'studyforge-keystore';
const CRYPTO_IDB_STORE = 'keys';
const CRYPTO_KEY_ID = 'aes-gcm-master';

interface EncryptedPayload {
  iv: string;
  ciphertext: string;
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) return '••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function openKeystoreIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(CRYPTO_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(CRYPTO_IDB_STORE)) {
        req.result.createObjectStore(CRYPTO_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getOrCreateMasterKey(): Promise<CryptoKey | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  try {
    const idb = await openKeystoreIdb();
    const existing = await new Promise<CryptoKey | null>((resolve, reject) => {
      const tx = idb.transaction(CRYPTO_IDB_STORE, 'readonly');
      const req = tx.objectStore(CRYPTO_IDB_STORE).get(CRYPTO_KEY_ID);
      req.onsuccess = () => resolve((req.result as CryptoKey | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    if (existing) return existing;

    const generated = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(CRYPTO_IDB_STORE, 'readwrite');
      tx.objectStore(CRYPTO_IDB_STORE).put(generated, CRYPTO_KEY_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return generated;
  } catch {
    return null;
  }
}

/**
 * Android-compatible encrypted key vault using WebCrypto AES-GCM with a non-extractable
 * CryptoKey persisted in app-private IndexedDB storage.
 */
export class AndroidKeyVault {
  private masterKey: CryptoKey | null = null;
  private keys: Partial<Record<AiProviderType, string>> = {};
  private persistChain: Promise<void> = Promise.resolve();
  private userId: string | null = null;

  private get storageKey(): string {
    if (!this.userId) return VAULT_STORAGE_KEY;
    const safe = this.userId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${VAULT_STORAGE_KEY}.${safe}`;
  }

  async setUserScope(userId: string | null): Promise<void> {
    await this.persistChain;
    this.userId = userId;
    this.keys = {};
    await this.loadFromStorage();
  }

  async init(): Promise<void> {
    this.masterKey = await getOrCreateMasterKey();
    await this.loadFromStorage();
  }

  private async loadFromStorage(): Promise<void> {
    const raw = localStorage.getItem(this.storageKey);
    if (!raw || !this.masterKey) return;

    try {
      const parsed = JSON.parse(raw) as EncryptedPayload;
      const iv = base64ToBytes(parsed.iv);
      const ciphertext = base64ToBytes(parsed.ciphertext);
      const plainBuffer = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        this.masterKey,
        ciphertext as BufferSource
      );
      const json = new TextDecoder().decode(plainBuffer);
      const decoded = JSON.parse(json) as Partial<Record<AiProviderType, string>>;
      this.keys = decoded ?? {};
    } catch {
      this.keys = {};
    }
  }

  isEncryptionAvailable(): boolean {
    return Boolean(this.masterKey);
  }

  private schedulePersist(): void {
    const snapshot = { ...this.keys };
    const key = this.masterKey;
    const targetStorageKey = this.storageKey;
    if (!key) return;

    this.persistChain = this.persistChain.then(async () => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(JSON.stringify(snapshot));
      const cipher = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        encoded
      );
      const payload: EncryptedPayload = {
        iv: bytesToBase64(iv),
        ciphertext: bytesToBase64(new Uint8Array(cipher)),
      };
      localStorage.setItem(targetStorageKey, JSON.stringify(payload));
    });
  }

  setApiKey(provider: AiProviderType, rawApiKey: string): ApiKeyStatus {
    if (!this.isEncryptionAvailable()) {
      throw new Error('Android secure WebCrypto storage is unavailable in this WebView.');
    }
    this.keys[provider] = rawApiKey.trim();
    this.schedulePersist();
    return this.getKeyStatus(provider);
  }

  deleteApiKey(provider: AiProviderType): ApiKeyStatus {
    delete this.keys[provider];
    this.schedulePersist();
    return this.getKeyStatus(provider);
  }

  getDecryptedKey(provider: AiProviderType): string | null {
    return this.keys[provider] ?? null;
  }

  getKeyStatus(provider: AiProviderType): ApiKeyStatus {
    const decrypted = this.getDecryptedKey(provider);
    return {
      provider,
      configured: Boolean(decrypted),
      maskedKey: decrypted ? maskApiKey(decrypted) : null,
      encryptionAvailable: this.isEncryptionAvailable(),
    };
  }

  getAllKeyStatuses(): ApiKeyStatus[] {
    const providers: AiProviderType[] = ['gemini', 'openai', 'anthropic', 'custom'];
    return providers.map((p) => this.getKeyStatus(p));
  }
}
