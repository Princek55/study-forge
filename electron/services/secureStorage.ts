import fs from 'node:fs';
import path from 'node:path';
import { safeStorage } from 'electron';
import { AiProviderType, ApiKeyStatus } from '../../shared/types';

interface VaultFile {
  keys: Partial<Record<AiProviderType, string>>;
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) return '••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

/**
 * Stores AI provider API keys encrypted with Windows DPAPI via Electron safeStorage.
 * Decrypted keys never leave the Electron main process.
 */
export class SecureKeyVault {
  private readonly baseDir: string;
  private userId: string | null = null;

  constructor(userDataDir: string, userId: string | null = null) {
    this.baseDir = userDataDir;
    this.userId = userId;
  }

  setUserScope(userId: string | null): void {
    this.userId = userId;
  }

  private get vaultPath(): string {
    if (!this.userId) return path.join(this.baseDir, 'vault.json');
    const safe = this.userId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return path.join(this.baseDir, `vault-${safe}.json`);
  }

  isEncryptionAvailable(): boolean {
    try {
      return safeStorage.isEncryptionAvailable();
    } catch {
      return false;
    }
  }

  private readVault(): VaultFile {
    try {
      if (!fs.existsSync(this.vaultPath)) return { keys: {} };
      const parsed = JSON.parse(fs.readFileSync(this.vaultPath, 'utf8')) as VaultFile;
      return { keys: parsed.keys ?? {} };
    } catch {
      return { keys: {} };
    }
  }

  private writeVault(vault: VaultFile): void {
    fs.mkdirSync(path.dirname(this.vaultPath), { recursive: true });
    fs.writeFileSync(this.vaultPath, JSON.stringify(vault, null, 2), { encoding: 'utf8', mode: 0o600 });
  }

  setApiKey(provider: AiProviderType, rawApiKey: string): ApiKeyStatus {
    if (!this.isEncryptionAvailable()) {
      throw new Error('Windows secure storage (DPAPI) is unavailable in this environment.');
    }
    const encrypted = safeStorage.encryptString(rawApiKey.trim()).toString('base64');
    const vault = this.readVault();
    vault.keys[provider] = encrypted;
    this.writeVault(vault);
    return this.getKeyStatus(provider);
  }

  deleteApiKey(provider: AiProviderType): ApiKeyStatus {
    const vault = this.readVault();
    delete vault.keys[provider];
    this.writeVault(vault);
    return this.getKeyStatus(provider);
  }

  /**
   * Main-process only! Never expose via IPC.
   */
  getDecryptedKey(provider: AiProviderType): string | null {
    const vault = this.readVault();
    const cipherB64 = vault.keys[provider];
    if (!cipherB64) return null;
    if (!this.isEncryptionAvailable()) return null;
    try {
      const buf = Buffer.from(cipherB64, 'base64');
      return safeStorage.decryptString(buf);
    } catch {
      return null;
    }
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
